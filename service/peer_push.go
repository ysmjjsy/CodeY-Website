package service

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"encoding/base64"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/golang-jwt/jwt/v5"
)

// The peer push pipeline (device-protocol §7) turns metadata-only push hints
// into APNs alert notifications. What leaves this server is deliberately thin:
// a category, a count, and generic copy — never a bot name, a thread, or one
// byte of the content the end-to-end envelope layer protects. The hints are
// advisory by design, so every failure mode here (unconfigured, rate-limited,
// APNs down, token dead) ends in a silent drop plus a server log line, never
// in an error propagated to the sender.
//
// APNs authentication is token-based (.p8 key, ES256). The key is deployment
// material and arrives exclusively through the environment:
//
//	APNS_KEY_ID      — the ten-character key identifier from the Apple console
//	APNS_TEAM_ID     — the Apple developer team identifier
//	APNS_TOPIC       — the app bundle id the notifications belong to
//	APNS_KEY_FILE    — path to the .p8 key file, or
//	APNS_KEY_BASE64  — the .p8 PEM, base64-encoded, for secret stores that
//	                   hand out strings rather than files
//
// Push is enabled only when the key id, team id, topic, and exactly one key
// source are all present; a partial configuration is a deployment mistake
// loud enough to log, and the pipeline stays disabled either way.

const (
	// peerPushJWTRefreshAfter is how long one bearer token is reused. APNs
	// invalidates provider tokens an hour after issue; refreshing well inside
	// the hour keeps a slow clock from ever sending an expired one.
	peerPushJWTRefreshAfter = 50 * time.Minute
	// peerPushAPNsTimeout bounds one delivery attempt end to end.
	peerPushAPNsTimeout = 10 * time.Second
	// peerPushExpirationSeconds is the apns-expiration of a hint delivery.
	// Hints are advisory, but "advisory" is no reason to drop a notification
	// for a phone that is offline for minutes; an hour bounds the staleness.
	peerPushExpirationSeconds = 3600
	// peerPushBurst and peerPushPerMinute rate-limit deliveries per target
	// device. The desktop already throttles hints to one per (device,
	// category) per sixty seconds, so three categories make three a minute
	// the honest ceiling of one account's desktops — this bucket absorbs the
	// boundary straddle and refuses sustained abuse beyond it.
	peerPushBurst     = 4.0
	peerPushPerMinute = 3.0
	// peerPushMaxInflight bounds concurrent delivery goroutines. A saturated
	// semaphore drops the hint: advisory work never queues without limit.
	peerPushMaxInflight = 64
	// peerPushBucketSweepAbove is the map size that triggers an idle-bucket
	// sweep; the buckets themselves cost nothing, but an attacker rotating
	// device registrations must not grow the map without bound.
	peerPushBucketSweepAbove = 4096
	// peerPushBucketIdleFor is how long a bucket may go unused before a sweep
	// drops it.
	peerPushBucketIdleFor = time.Hour

	peerPushHostProduction = "https://api.push.apple.com"
	peerPushHostSandbox    = "https://api.sandbox.push.apple.com"
)

// PeerPushCategories is the closed category vocabulary of device-protocol §7.
var peerPushCategories = map[string]struct{}{
	"approval-pending": {},
	"run-settled":      {},
	"question-pending": {},
}

// IsPeerPushCategory reports whether the category belongs to the protocol's
// closed set; the relay validates with it before the hint ever reaches the
// dispatcher.
func IsPeerPushCategory(category string) bool {
	_, ok := peerPushCategories[category]
	return ok
}

type peerPushBucket struct {
	tokens     float64
	lastRefill time.Time
}

type PeerPushService struct {
	keyID       string
	teamID      string
	topic       string
	key         *ecdsa.PrivateKey
	prodHost    string
	sandboxHost string
	httpClient  *http.Client

	mu          sync.Mutex
	cachedJWT   string
	jwtIssuedAt time.Time
	buckets     map[string]*peerPushBucket
	inflight    chan struct{}
}

// PeerPush is the process-wide delivery pipeline. It is nil until
// ConfigurePeerPush reads a complete configuration; tests replace it
// outright the same way the relay tests replace the hub.
var PeerPush *PeerPushService

// ConfigurePeerPush reads the APNs configuration from the environment and
// arms the pipeline. An entirely absent configuration is the ordinary case
// for deployments without the mobile app and stays silent; a partial or
// unreadable one is a deployment mistake and is logged as such. Either way a
// broken configuration disables push rather than crashing startup.
func ConfigurePeerPush() {
	keyID := strings.TrimSpace(common.GetEnvOrDefaultString("APNS_KEY_ID", ""))
	teamID := strings.TrimSpace(common.GetEnvOrDefaultString("APNS_TEAM_ID", ""))
	topic := strings.TrimSpace(common.GetEnvOrDefaultString("APNS_TOPIC", ""))
	keyFile := strings.TrimSpace(common.GetEnvOrDefaultString("APNS_KEY_FILE", ""))
	keyBase64 := strings.TrimSpace(common.GetEnvOrDefaultString("APNS_KEY_BASE64", ""))
	if keyID == "" && teamID == "" && topic == "" && keyFile == "" && keyBase64 == "" {
		return
	}
	if keyID == "" || teamID == "" || topic == "" || (keyFile == "") == (keyBase64 == "") {
		common.SysError(common.LogText("APNs push is partially configured (key id, team id, topic, and exactly one of key file or key base64 are required); peer push stays disabled"))
		return
	}
	var pemBytes []byte
	var err error
	if keyFile != "" {
		pemBytes, err = os.ReadFile(keyFile)
		if err != nil {
			common.SysError(common.LogText("failed to read APNs key file: %s; peer push stays disabled", err.Error()))
			return
		}
	} else {
		pemBytes, err = base64.StdEncoding.DecodeString(keyBase64)
		if err != nil {
			common.SysError(common.LogText("failed to decode APNS_KEY_BASE64: %s; peer push stays disabled", err.Error()))
			return
		}
	}
	key, err := jwt.ParseECPrivateKeyFromPEM(pemBytes)
	if err != nil {
		common.SysError(common.LogText("failed to parse the APNs key: %s; peer push stays disabled", err.Error()))
		return
	}
	PeerPush = NewPeerPushService(keyID, teamID, topic, key, peerPushHostProduction, peerPushHostSandbox, nil)
	common.SysLog(common.LogText("APNs peer push enabled for topic %s", topic))
}

// NewPeerPushService builds one pipeline. A nil HTTP client gets the
// production transport; tests pass their own together with httptest hosts.
func NewPeerPushService(keyID, teamID, topic string, key *ecdsa.PrivateKey, prodHost, sandboxHost string, httpClient *http.Client) *PeerPushService {
	if httpClient == nil {
		httpClient = &http.Client{
			Timeout: peerPushAPNsTimeout,
			Transport: &http.Transport{
				// APNs terminates HTTP/2 only; ALPN negotiation on the TLS
				// handshake selects it without any further wiring.
				ForceAttemptHTTP2: true,
			},
		}
	}
	return &PeerPushService{
		keyID:       keyID,
		teamID:      teamID,
		topic:       topic,
		key:         key,
		prodHost:    prodHost,
		sandboxHost: sandboxHost,
		httpClient:  httpClient,
		buckets:     make(map[string]*peerPushBucket),
		inflight:    make(chan struct{}, peerPushMaxInflight),
	}
}

// PeerPushEnabled reports whether the pipeline is armed. The relay declares
// the push capability exactly when this is true.
func PeerPushEnabled() bool {
	return PeerPush != nil
}

// bearerToken returns a cached provider token, signing a fresh ES256 JWT when
// the cached one approaches its one-hour APNs lifetime.
func (svc *PeerPushService) bearerToken(now time.Time) (string, error) {
	svc.mu.Lock()
	defer svc.mu.Unlock()
	if svc.cachedJWT != "" && now.Sub(svc.jwtIssuedAt) < peerPushJWTRefreshAfter {
		return svc.cachedJWT, nil
	}
	return svc.signBearerTokenLocked(now)
}

func (svc *PeerPushService) refreshBearerToken(now time.Time) (string, error) {
	svc.mu.Lock()
	defer svc.mu.Unlock()
	svc.cachedJWT = ""
	return svc.signBearerTokenLocked(now)
}

func (svc *PeerPushService) signBearerTokenLocked(now time.Time) (string, error) {
	claims := jwt.RegisteredClaims{
		Issuer:   svc.teamID,
		IssuedAt: jwt.NewNumericDate(now),
	}
	token := jwt.NewWithClaims(jwt.SigningMethodES256, claims)
	token.Header["kid"] = svc.keyID
	signed, err := token.SignedString(svc.key)
	if err != nil {
		return "", err
	}
	svc.cachedJWT = signed
	svc.jwtIssuedAt = now
	return signed, nil
}

// allowDelivery applies the per-target-device delivery budget. The map sweep
// is lazy and rare: it runs only when the map outgrows the bound, and drops
// buckets no delivery has touched within the hour.
func (svc *PeerPushService) allowDelivery(userID int, deviceId string, now time.Time) bool {
	key := deviceId + "/" + strconv.Itoa(userID)
	svc.mu.Lock()
	defer svc.mu.Unlock()
	if len(svc.buckets) > peerPushBucketSweepAbove {
		for bucketKey, bucket := range svc.buckets {
			if now.Sub(bucket.lastRefill) > peerPushBucketIdleFor {
				delete(svc.buckets, bucketKey)
			}
		}
	}
	bucket := svc.buckets[key]
	if bucket == nil {
		bucket = &peerPushBucket{tokens: peerPushBurst, lastRefill: now}
		svc.buckets[key] = bucket
	}
	elapsed := now.Sub(bucket.lastRefill).Seconds()
	if elapsed > 0 {
		bucket.tokens = min(peerPushBurst, bucket.tokens+elapsed*peerPushPerMinute/60.0)
		bucket.lastRefill = now
	}
	if bucket.tokens < 1 {
		return false
	}
	bucket.tokens--
	return true
}

type apnsAlert struct {
	Title string `json:"title"`
	Body  string `json:"body"`
}

type apnsPayload struct {
	Aps struct {
		Alert    apnsAlert `json:"alert"`
		Sound    string    `json:"sound"`
		ThreadId string    `json:"thread-id"`
	} `json:"aps"`
	// Category and count ride outside the aps envelope so the client can
	// route on them — the protocol promises exactly these two facts and no
	// more, and the client localizes its own reaction to them.
	Category string `json:"category"`
	Count    int    `json:"count"`
}

// peerPushCopyKeys maps a category onto its title and body message keys. The
// copy is generic by design: the hint carries no content, so the alert can
// only say that something of a kind is waiting.
func peerPushCopyKeys(category string) (titleKey, bodyKey string, ok bool) {
	switch category {
	case "approval-pending":
		return i18n.MsgPushApprovalPendingTitle, i18n.MsgPushApprovalPendingBody, true
	case "run-settled":
		return i18n.MsgPushRunSettledTitle, i18n.MsgPushRunSettledBody, true
	case "question-pending":
		return i18n.MsgPushQuestionPendingTitle, i18n.MsgPushQuestionPendingBody, true
	}
	return "", "", false
}

// DispatchPeerPushHint delivers one validated hint to the target device's
// registered push token. It never blocks the caller: budget checks are
// synchronous and cheap, and the delivery itself runs on a bounded pool of
// goroutines. Every outcome — no registration, over budget, dead token, APNs
// error — is terminal for the hint; there is no retry because the next hint
// is the retry.
func DispatchPeerPushHint(userID int, deviceId, category string, count int) {
	svc := PeerPush
	if svc == nil {
		return
	}
	if _, _, ok := peerPushCopyKeys(category); !ok || count < 1 {
		return
	}
	now := time.Now()
	if !svc.allowDelivery(userID, deviceId, now) {
		return
	}
	select {
	case svc.inflight <- struct{}{}:
	default:
		// The delivery pool is saturated: the hint is advisory, so dropping
		// it beats queueing work a flapping deployment would pay for.
		return
	}
	go func() {
		// A panic inside a detached delivery goroutine would kill the whole
		// process for the sake of one advisory notification. The crash is
		// still loud in the log; it is just not allowed to be fatal.
		defer func() {
			if recovered := recover(); recovered != nil {
				common.SysError(common.LogText("peer push delivery panicked: %v", recovered))
			}
			<-svc.inflight
		}()
		svc.deliver(userID, deviceId, category, count, now)
	}()
}

func (svc *PeerPushService) deliver(userID int, deviceId, category string, count int, now time.Time) {
	registration, found, err := model.GetPeerPushRegistration(userID, deviceId, model.PeerPushPlatformAPNs)
	if err != nil {
		common.SysError(common.LogText("failed to load the peer push registration: %s", err.Error()))
		return
	}
	if !found {
		return
	}
	host := svc.prodHost
	if registration.Environment == model.PeerPushEnvironmentSandbox {
		host = svc.sandboxHost
	}
	if err := i18n.Init(); err != nil {
		common.SysError(common.LogText("failed to initialize notification translations: %s", err.Error()))
		return
	}
	titleKey, bodyKey, _ := peerPushCopyKeys(category)
	lang := i18n.UserLang(userID)
	payload := apnsPayload{Category: category, Count: count}
	payload.Aps.Alert = apnsAlert{
		Title: i18n.Translate(lang, titleKey),
		Body:  i18n.Translate(lang, bodyKey),
	}
	payload.Aps.Sound = "default"
	payload.Aps.ThreadId = "codey-" + category
	body, err := common.Marshal(payload)
	if err != nil {
		common.SysError(common.LogText("failed to encode the APNs payload: %s", err.Error()))
		return
	}
	bearer, err := svc.bearerToken(now)
	if err != nil {
		common.SysError(common.LogText("failed to sign the APNs provider token: %s", err.Error()))
		return
	}
	status, reason := svc.send(host, registration.PushToken, bearer, body, now)
	if status == http.StatusForbidden && reason == "ExpiredProviderToken" {
		// The provider token outlived its hour before the cache noticed —
		// the one clock-skew failure a retry can actually fix. Signing a
		// fresh token costs nothing, so the retry happens exactly once and
		// every later failure is terminal like any other.
		bearer, err = svc.refreshBearerToken(now)
		if err != nil {
			common.SysError(common.LogText("failed to sign the APNs provider token: %s", err.Error()))
			return
		}
		status, reason = svc.send(host, registration.PushToken, bearer, body, now)
	}
	if status == http.StatusOK {
		return
	}
	if reason == "" {
		reason = strconv.Itoa(status)
	}
	switch reason {
	case "BadDeviceToken", "Unregistered":
		// APNs declares the token dead, and the registration is cleaned up so
		// nothing keeps paying delivery attempts for it. The cleanup is
		// conditional on the token: the client may already have registered a
		// live replacement, and a stale delivery's refusal must not kill it.
		if err := model.DeletePeerPushRegistrationByToken(userID, deviceId, model.PeerPushPlatformAPNs, registration.PushToken); err != nil {
			common.SysError(common.LogText("failed to clean up the dead APNs registration: %s", err.Error()))
		}
		common.SysLog(common.LogText("APNs declared a device token dead (%s); the registration was removed", reason))
	default:
		common.SysError(common.LogText("APNs refused a delivery: %s", reason))
	}
}

// send performs one delivery attempt and reports the HTTP status together
// with the APNs refusal reason, which is "" when the body carried none.
// Transport-level failure is reported as status zero with an empty reason,
// and the attempt is otherwise indistinguishable: advisory work does not
// retry it.
func (svc *PeerPushService) send(host, pushToken, bearer string, body []byte, now time.Time) (int, string) {
	request, err := http.NewRequestWithContext(context.Background(), http.MethodPost,
		host+"/3/device/"+pushToken, bytes.NewReader(body))
	if err != nil {
		common.SysError(common.LogText("failed to build the APNs request: %s", err.Error()))
		return 0, ""
	}
	request.Header.Set("authorization", "bearer "+bearer)
	request.Header.Set("apns-topic", svc.topic)
	request.Header.Set("apns-push-type", "alert")
	request.Header.Set("apns-priority", "10")
	request.Header.Set("apns-expiration", strconv.FormatInt(now.Unix()+peerPushExpirationSeconds, 10))
	response, err := svc.httpClient.Do(request)
	if err != nil {
		common.SysError(common.LogText("APNs delivery failed: %s", err.Error()))
		return 0, ""
	}
	defer CloseResponseBodyGracefully(response)
	if response.StatusCode == http.StatusOK {
		return response.StatusCode, ""
	}
	// APNs answers failures with a small JSON object whose reason names the
	// refusal.
	responseBody, _ := io.ReadAll(io.LimitReader(response.Body, 4096))
	var parsed struct {
		Reason string `json:"reason"`
	}
	if common.Unmarshal(responseBody, &parsed) == nil {
		return response.StatusCode, parsed.Reason
	}
	return response.StatusCode, ""
}
