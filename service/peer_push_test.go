package service

import (
	"crypto/ecdsa"
	"crypto/ed25519"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/glebarez/sqlite"
	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// The push pipeline tests run the dispatcher end to end against a fake APNs
// server: what the contract promises is the shape of what leaves this host —
// the device endpoint URL, the bearer JWT, the apns headers, and a payload
// that carries the category and count and nothing more. Real APNs delivery
// needs Apple developer credentials and is a deployment acceptance item, not
// something this suite can or should fake into existence.

type capturedApnsRequest struct {
	path          string
	authorization string
	topic         string
	pushType      string
	priority      string
	expiration    string
	body          []byte
}

type fakeApnsServer struct {
	server   *httptest.Server
	requests chan capturedApnsRequest
	// status and reason shape every answer the fake gives. recoverAfter flips
	// the answer back to 200 once that many requests have arrived, which is
	// how the ExpiredProviderToken retry test plays a server that heals.
	status       int
	reason       string
	recoverAfter int
	served       atomic.Int64
}

func newFakeApnsServer(t *testing.T) *fakeApnsServer {
	t.Helper()
	fake := &fakeApnsServer{
		requests: make(chan capturedApnsRequest, 16),
		status:   http.StatusOK,
	}
	fake.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		assert.NoError(t, err)
		fake.requests <- capturedApnsRequest{
			path:          r.URL.Path,
			authorization: r.Header.Get("authorization"),
			topic:         r.Header.Get("apns-topic"),
			pushType:      r.Header.Get("apns-push-type"),
			priority:      r.Header.Get("apns-priority"),
			expiration:    r.Header.Get("apns-expiration"),
			body:          body,
		}
		served := fake.served.Add(1)
		status, reason := fake.status, fake.reason
		if fake.recoverAfter > 0 && served > int64(fake.recoverAfter) {
			status, reason = http.StatusOK, ""
		}
		if status != http.StatusOK {
			w.WriteHeader(status)
			if reason != "" {
				_, _ = w.Write([]byte(`{"reason":"` + reason + `"}`))
			}
			return
		}
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(fake.server.Close)
	return fake
}

func (fake *fakeApnsServer) next(t *testing.T) capturedApnsRequest {
	t.Helper()
	select {
	case captured := <-fake.requests:
		return captured
	case <-time.After(3 * time.Second):
		t.Fatal("no APNs request arrived")
		return capturedApnsRequest{}
	}
}

func (fake *fakeApnsServer) expectNone(t *testing.T, within time.Duration) {
	t.Helper()
	select {
	case captured := <-fake.requests:
		t.Fatalf("an unexpected APNs request arrived: %s", captured.path)
	case <-time.After(within):
	}
}

func setupPeerPushTest(t *testing.T) (*ecdsa.PrivateKey, *fakeApnsServer) {
	t.Helper()
	previousDB := model.DB
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.PeerDevice{}, &model.PeerPushRegistration{}))
	model.DB = db
	require.NoError(t, i18n.Init())
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	fake := newFakeApnsServer(t)
	previousPipeline := PeerPush
	PeerPush = NewPeerPushService("TESTKEYID1", "TESTTEAM01", "sh.codey.mobile", key, fake.server.URL, fake.server.URL, fake.server.Client())
	t.Cleanup(func() {
		model.DB = previousDB
		PeerPush = previousPipeline
	})
	return key, fake
}

var peerPushUserCounter atomic.Int64

func registerPeerPushUserDevice(t *testing.T, tokenHex, environment string) int {
	t.Helper()
	suffix := fmt.Sprintf("%d-%s", peerPushUserCounter.Add(1), tokenHex[:8])
	user := &model.User{
		Username: "push-user-" + suffix, Password: "unused", Role: common.RoleCommonUser,
		Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: suffix,
	}
	require.NoError(t, model.DB.Create(user).Error)
	public, _, err := ed25519.GenerateKey(rand.Reader)
	require.NoError(t, err)
	deviceId := model.PeerDeviceIdFor(public)
	require.NoError(t, model.UpsertPeerDevice(user.Id, &model.PeerDevice{
		DeviceId:      deviceId,
		Ed25519Pubkey: base64.StdEncoding.EncodeToString(public),
		X25519Pubkey:  base64.StdEncoding.EncodeToString(make([]byte, 32)),
		DisplayName:   "Test Phone",
		AvatarShape:   "circle",
		AvatarColor:   "ink",
	}, common.GetTimestamp()))
	require.NoError(t, model.UpsertPeerPushRegistration(user.Id, &model.PeerPushRegistration{
		DeviceId:    deviceId,
		Platform:    model.PeerPushPlatformAPNs,
		PushToken:   tokenHex,
		Environment: environment,
	}, common.GetTimestamp()))
	return user.Id
}

// peerPushDeviceId resolves the device id registered for one user; the tests
// have exactly one device per user.
func peerPushDeviceId(t *testing.T, userID int) string {
	t.Helper()
	devices, err := model.ListPeerDevices(userID)
	require.NoError(t, err)
	require.Len(t, devices, 1)
	return devices[0].DeviceId
}

func TestPeerPushHintDelivery(t *testing.T) {
	key, fake := setupPeerPushTest(t)
	tokenHex := strings.Repeat("ab", 32)
	userID := registerPeerPushUserDevice(t, tokenHex, model.PeerPushEnvironmentProduction)
	deviceId := peerPushDeviceId(t, userID)

	DispatchPeerPushHint(userID, deviceId, "approval-pending", 3)
	captured := fake.next(t)

	assert.Equal(t, "/3/device/"+tokenHex, captured.path)
	assert.Equal(t, "sh.codey.mobile", captured.topic)
	assert.Equal(t, "alert", captured.pushType)
	assert.Equal(t, "10", captured.priority)
	assert.NotEmpty(t, captured.expiration)

	// The bearer token is an ES256 JWT naming the configured key and team.
	bearer, ok := strings.CutPrefix(captured.authorization, "bearer ")
	require.True(t, ok, "the authorization header must be a bearer token")
	parsed, _, err := jwt.NewParser().ParseUnverified(bearer, &jwt.RegisteredClaims{})
	require.NoError(t, err)
	assert.Equal(t, "TESTKEYID1", parsed.Header["kid"])
	assert.Equal(t, jwt.SigningMethodES256.Alg(), parsed.Header["alg"])
	issuer, err := parsed.Claims.GetIssuer()
	require.NoError(t, err)
	assert.Equal(t, "TESTTEAM01", issuer)
	// The signature is real: the provider token is verifiable with the key's
	// public half, the way APNs verifies it.
	verified, err := jwt.ParseWithClaims(bearer, &jwt.RegisteredClaims{}, func(token *jwt.Token) (any, error) {
		return &key.PublicKey, nil
	})
	require.NoError(t, err)
	assert.True(t, verified.Valid)

	// The payload is the whole contract: generic localized copy, the category
	// and count for client-side routing, and not one byte more of meaning.
	var payload struct {
		Aps struct {
			Alert struct {
				Title string `json:"title"`
				Body  string `json:"body"`
			} `json:"alert"`
			Sound    string `json:"sound"`
			ThreadId string `json:"thread-id"`
		} `json:"aps"`
		Category string `json:"category"`
		Count    int    `json:"count"`
	}
	require.NoError(t, common.Unmarshal(captured.body, &payload))
	assert.Equal(t, "approval-pending", payload.Category)
	assert.Equal(t, 3, payload.Count)
	assert.Equal(t, "default", payload.Aps.Sound)
	assert.Equal(t, "codey-approval-pending", payload.Aps.ThreadId)
	assert.Equal(t, i18n.Translate("", i18n.MsgPushApprovalPendingTitle), payload.Aps.Alert.Title)
	assert.Equal(t, i18n.Translate("", i18n.MsgPushApprovalPendingBody), payload.Aps.Alert.Body)
	assert.NotContains(t, payload.Aps.Alert.Title+payload.Aps.Alert.Body, "approval-pending", "the category is routing metadata and must not leak into the alert copy")
}

func TestPeerPushCategoryCopy(t *testing.T) {
	_, fake := setupPeerPushTest(t)
	for index, category := range []string{"run-settled", "question-pending"} {
		tokenHex := strings.Repeat(fmt.Sprintf("c%d", index), 32)
		userID := registerPeerPushUserDevice(t, tokenHex, model.PeerPushEnvironmentProduction)
		DispatchPeerPushHint(userID, peerPushDeviceId(t, userID), category, 1)
		captured := fake.next(t)
		assert.Contains(t, string(captured.body), `"category":"`+category+`"`)
		assert.Contains(t, string(captured.body), `"thread-id":"codey-`+category+`"`)
	}
}

func TestPeerPushDeadTokenCleanup(t *testing.T) {
	_, fake := setupPeerPushTest(t)
	for _, tc := range []struct {
		name   string
		status int
		reason string
	}{
		{"bad device token", http.StatusBadRequest, "BadDeviceToken"},
		{"unregistered", http.StatusGone, "Unregistered"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			fake.status = tc.status
			fake.reason = tc.reason
			defer func() { fake.status, fake.reason = http.StatusOK, "" }()

			tokenHex := strings.Repeat("ef", 32)
			userID := registerPeerPushUserDevice(t, tokenHex, model.PeerPushEnvironmentProduction)
			deviceId := peerPushDeviceId(t, userID)
			DispatchPeerPushHint(userID, deviceId, "run-settled", 1)
			fake.next(t)
			require.Eventually(t, func() bool {
				_, found, err := model.GetPeerPushRegistration(userID, deviceId, model.PeerPushPlatformAPNs)
				return err == nil && !found
			}, 3*time.Second, 10*time.Millisecond, "a dead token must remove its registration")
		})
	}
}

func TestPeerPushExpiredProviderTokenRetriesOnce(t *testing.T) {
	_, fake := setupPeerPushTest(t)
	tokenHex := strings.Repeat("ab", 32)
	userID := registerPeerPushUserDevice(t, tokenHex, model.PeerPushEnvironmentProduction)
	deviceId := peerPushDeviceId(t, userID)

	// The first attempt hits the one clock-skew failure a fresh signature
	// fixes; the retry succeeds and the delivery completes.
	fake.status = http.StatusForbidden
	fake.reason = "ExpiredProviderToken"
	fake.recoverAfter = 1
	DispatchPeerPushHint(userID, deviceId, "run-settled", 2)
	first := fake.next(t)
	second := fake.next(t)
	assert.Equal(t, first.path, second.path)
	assert.NotEqual(t, first.authorization, second.authorization, "the retry must carry a freshly signed provider token")
	// The refusal is not a dead token: the registration survives.
	_, found, err := model.GetPeerPushRegistration(userID, deviceId, model.PeerPushPlatformAPNs)
	require.NoError(t, err)
	assert.True(t, found)
}

func TestPeerPushSilentDrops(t *testing.T) {
	_, fake := setupPeerPushTest(t)
	tokenHex := strings.Repeat("ab", 32)
	userID := registerPeerPushUserDevice(t, tokenHex, model.PeerPushEnvironmentProduction)
	deviceId := peerPushDeviceId(t, userID)

	// No delivery happens for an unknown category, a non-positive count, or a
	// device without a push registration.
	DispatchPeerPushHint(userID, deviceId, "content-leak", 1)
	DispatchPeerPushHint(userID, deviceId, "approval-pending", 0)
	otherUser := &model.User{
		Username: "push-naked", Password: "unused", Role: common.RoleCommonUser,
		Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: "push-naked",
	}
	require.NoError(t, model.DB.Create(otherUser).Error)
	DispatchPeerPushHint(otherUser.Id, "peer-"+strings.Repeat("0f", 16), "approval-pending", 1)
	fake.expectNone(t, 300*time.Millisecond)

	// An unconfigured pipeline drops every hint without a word.
	previous := PeerPush
	PeerPush = nil
	defer func() { PeerPush = previous }()
	DispatchPeerPushHint(userID, deviceId, "approval-pending", 1)
	fake.expectNone(t, 200*time.Millisecond)
}

func TestPeerPushDeliveryBudget(t *testing.T) {
	key, _ := setupPeerPushTest(t)
	svc := NewPeerPushService("k", "t", "topic", key, "https://unused", "https://unused", nil)
	now := time.Now()
	// The burst absorbs the boundary straddle of the desktop's per-category
	// throttle; sustained traffic beyond it is refused.
	for index := range 4 {
		assert.True(t, svc.allowDelivery(1, "peer-device", now.Add(time.Duration(index)*time.Millisecond)), "attempt %d within burst", index+1)
	}
	assert.False(t, svc.allowDelivery(1, "peer-device", now.Add(5*time.Millisecond)), "the fifth hint inside the burst window is dropped")
	// A different device of the same account has its own budget.
	assert.True(t, svc.allowDelivery(1, "peer-other-device", now.Add(5*time.Millisecond)))
	// After a minute the honest rate — one hint per category — fits again.
	assert.True(t, svc.allowDelivery(1, "peer-device", now.Add(61*time.Second)))
}

func TestPeerPushSandboxHostSelection(t *testing.T) {
	key, fake := setupPeerPushTest(t)
	prodFake := newFakeApnsServer(t)
	PeerPush = NewPeerPushService("TESTKEYID1", "TESTTEAM01", "sh.codey.mobile", key, prodFake.server.URL, fake.server.URL, fake.server.Client())

	tokenHex := strings.Repeat("ab", 32)
	userID := registerPeerPushUserDevice(t, tokenHex, model.PeerPushEnvironmentSandbox)
	DispatchPeerPushHint(userID, peerPushDeviceId(t, userID), "approval-pending", 1)
	captured := fake.next(t)
	assert.Equal(t, "/3/device/"+tokenHex, captured.path, "a sandbox registration must reach the sandbox host")
	prodFake.expectNone(t, 200*time.Millisecond)
}
