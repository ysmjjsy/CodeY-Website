package controller

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/gorilla/websocket"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// The relay hub tests run the real endpoint over httptest: authentication,
// the upgrade, routing, and the closed status set are all observable wire
// behavior. The envelope bytes are the contract, so the forwarding cases
// compare raw frame text instead of decoded JSON.

func setupPeerRelayTest(t *testing.T) {
	t.Helper()
	previousDB := model.DB
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	// One in-memory database per connection would make the hub's concurrent
	// registration lookups flaky; a single connection keeps every goroutine
	// on the same database.
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.AutoMigrate(
		&model.User{}, &model.UserSession{}, &model.PeerDevice{},
		&model.PeerDropboxEnvelope{}, &model.UserAccessToken{}, &model.AuditLog{},
		&model.PeerPushRegistration{},
	))
	model.DB = db
	gin.SetMode(gin.TestMode)
	previousHub := peerRelay
	peerRelay = newPeerRelayHub()
	// Sessions resolve through the database fallback; the default-enabled
	// redis flag would otherwise chase a client that does not exist in tests.
	previousRedis := common.RedisEnabled
	common.RedisEnabled = false
	t.Cleanup(func() {
		// WebSocket handlers outlive their test unless the clients are gone:
		// they run in hijacked connections the httptest server does not wait
		// for. Every test closes its client connections before this cleanup
		// runs, so the hub must drain here before the globals move back, or
		// late frames would hit the previous database.
		drained := assert.Eventually(t, func() bool {
			return peerRelay.inflight.Load() == 0
		}, 3*time.Second, 10*time.Millisecond)
		if !drained {
			t.Errorf("relay connections still in flight at test cleanup")
		}
		model.DB = previousDB
		peerRelay = previousHub
		common.RedisEnabled = previousRedis
	})
}

func newPeerRelayUser(t *testing.T, username string) (*model.User, string) {
	t.Helper()
	user := createPeerControllerUser(t, username)
	bundle, err := service.CreateLoginSession(user.Id, "test", "127.0.0.1", "peer-relay-test")
	require.NoError(t, err)
	require.NotEmpty(t, bundle.AccessToken)
	return user, bundle.AccessToken
}

func registerPeerRelayDevice(t *testing.T, userId int, device peerDirectoryTestDevice, displayName string) {
	t.Helper()
	require.NoError(t, model.UpsertPeerDevice(userId, &model.PeerDevice{
		DeviceId:      device.deviceId,
		Ed25519Pubkey: base64.StdEncoding.EncodeToString(device.edPublic),
		X25519Pubkey:  base64.StdEncoding.EncodeToString(device.xPublic),
		DisplayName:   displayName,
		AvatarShape:   "circle",
		AvatarColor:   "ink",
	}, common.GetTimestamp()))
}

func newPeerRelayServer(t *testing.T) *httptest.Server {
	t.Helper()
	engine := gin.New()
	// Mirror the production /api chain in router/api-router.go: the upgrade
	// has to survive every response-writer wrapper it installs. This is the
	// honest version of the test — a chain the real deployment cannot use
	// would pass with a bare handler.
	engine.Use(gzip.Gzip(gzip.DefaultCompression))
	engine.Use(middleware.AccessTokenAudit())
	engine.Use(middleware.BodyStorageCleanup())
	engine.Use(middleware.GlobalAPIRateLimit())
	engine.Use(middleware.DisableCache())
	engine.GET("/api/codey/peer/relay/ws", middleware.UserAuth(), PeerRelayWebSocket)
	server := httptest.NewServer(engine)
	t.Cleanup(server.Close)
	return server
}

func dialPeerRelay(t *testing.T, server *httptest.Server, token, deviceId string) (*websocket.Conn, *http.Response, error) {
	t.Helper()
	url := "ws" + strings.TrimPrefix(server.URL, "http") + "/api/codey/peer/relay/ws?device_id=" + deviceId
	header := http.Header{}
	if token != "" {
		header.Set("Authorization", "Bearer "+token)
	}
	return websocket.DefaultDialer.Dial(url, header)
}

func mustDialPeerRelay(t *testing.T, server *httptest.Server, token, deviceId string) *websocket.Conn {
	t.Helper()
	conn, response, err := dialPeerRelay(t, server, token, deviceId)
	require.NoError(t, err, "handshake failed: %+v", response)
	t.Cleanup(func() { _ = conn.Close() })
	return conn
}

func writePeerRelaySend(t *testing.T, conn *websocket.Conn, frame string) {
	t.Helper()
	require.NoError(t, conn.WriteMessage(websocket.TextMessage, []byte(frame)))
}

func readPeerRelayText(t *testing.T, conn *websocket.Conn) string {
	t.Helper()
	require.NoError(t, conn.SetReadDeadline(time.Now().Add(5*time.Second)))
	messageType, data, err := conn.ReadMessage()
	require.NoError(t, err)
	require.Equal(t, websocket.TextMessage, messageType)
	require.NoError(t, conn.SetReadDeadline(time.Time{}))
	return string(data)
}

func peerRelayFrameJSON(relayId, to, envelope string) string {
	return `{"type":"send","id":"` + relayId + `","to":"` + to + `","envelope":` + envelope + `}`
}

func TestPeerRelayForwardAndStatuses(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-alice")
	bob, _ := newPeerRelayUser(t, "relay-bob")
	alicePhone := newPeerDirectoryTestDevice(t)
	aliceDesk := newPeerDirectoryTestDevice(t)
	bobDesk := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, alicePhone, "Alice Phone")
	registerPeerRelayDevice(t, alice.Id, aliceDesk, "Alice Desktop")
	registerPeerRelayDevice(t, bob.Id, bobDesk, "Bob Desktop")

	phone := mustDialPeerRelay(t, server, aliceToken, alicePhone.deviceId)
	desk := mustDialPeerRelay(t, server, aliceToken, aliceDesk.deviceId)

	// Same-account forwarding: the envelope carries whitespace, HTML-significant
	// characters, and a signed-payload shape that must survive byte-for-byte.
	envelope := `{  "sig" : "<+&é>", "counter":7 , "body":{"req":[1,  2 ,3],"z":null} }`
	writePeerRelaySend(t, phone, peerRelayFrameJSON("r-1", aliceDesk.deviceId, envelope))

	forwarded := readPeerRelayText(t, desk)
	expected := `{"type":"frame","from":"` + alicePhone.deviceId + `","envelope":` + envelope + `}`
	assert.Equal(t, expected, forwarded, "the envelope bytes must arrive verbatim inside the frame")
	assert.Equal(t,
		`{"type":"status","id":"r-1","status":"delivered"}`,
		readPeerRelayText(t, phone))

	// A registered device of another account is not a recipient, and neither
	// is a well-shaped but unregistered id: both are unknown-recipient.
	writePeerRelaySend(t, phone, peerRelayFrameJSON("r-2", bobDesk.deviceId, `{"x":1}`))
	unregistered := model.PeerDeviceIdFor(make([]byte, 32))
	writePeerRelaySend(t, phone, peerRelayFrameJSON("r-3", unregistered, `{"x":1}`))
	assert.Equal(t,
		`{"type":"status","id":"r-2","status":"unknown-recipient"}`,
		readPeerRelayText(t, phone), "cross-account recipients must be refused")
	assert.Equal(t,
		`{"type":"status","id":"r-3","status":"unknown-recipient"}`,
		readPeerRelayText(t, phone))

	// A registered device that is not connected gets the live-refusal answer.
	require.NoError(t, desk.Close())
	require.Eventually(t, func() bool {
		peerRelay.mu.Lock()
		defer peerRelay.mu.Unlock()
		return peerRelay.byDevice[alice.Id][aliceDesk.deviceId] == nil
	}, 3*time.Second, 10*time.Millisecond, "the closed desktop must leave the hub")
	writePeerRelaySend(t, phone, peerRelayFrameJSON("r-4", aliceDesk.deviceId, `{"x":1}`))
	assert.Equal(t,
		`{"type":"status","id":"r-4","status":"offline"}`,
		readPeerRelayText(t, phone))

	// The relay persists nothing: no envelope rows exist for anything above.
	var stored int64
	require.NoError(t, model.DB.Model(&model.PeerDropboxEnvelope{}).Count(&stored).Error)
	assert.Zero(t, stored)
}

func TestPeerRelayRefusesContractViolations(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-shape-alice")
	alicePhone := newPeerDirectoryTestDevice(t)
	aliceDesk := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, alicePhone, "Alice Phone")
	registerPeerRelayDevice(t, alice.Id, aliceDesk, "Alice Desktop")

	phone := mustDialPeerRelay(t, server, aliceToken, alicePhone.deviceId)
	desk := mustDialPeerRelay(t, server, aliceToken, aliceDesk.deviceId)

	// Sender impersonation is impossible: the wire never supplies "from".
	// Carrying the field at all — even the connection's own id — is invalid,
	// and the recipient sees nothing.
	spoofed := peerRelayFrameJSON("s-1", aliceDesk.deviceId, `{"x":1}`)
	spoofed = strings.Replace(spoofed, `{"type"`, `{"from":"`+aliceDesk.deviceId+`","type"`, 1)
	writePeerRelaySend(t, phone, spoofed)
	ownId := peerRelayFrameJSON("s-2", aliceDesk.deviceId, `{"x":1}`)
	ownId = strings.Replace(ownId, `{"type"`, `{"from":"`+alicePhone.deviceId+`","type"`, 1)
	writePeerRelaySend(t, phone, ownId)

	writePeerRelaySend(t, phone, `{"type":"send","id":"s-3","to":"`+aliceDesk.deviceId+`"}`)
	writePeerRelaySend(t, phone, `{"type":"send","id":"s-4","to":"`+aliceDesk.deviceId+`","envelope":null}`)
	writePeerRelaySend(t, phone, `{"type":"send","id":"s-5","to":"not-a-device","envelope":{}}`)
	writePeerRelaySend(t, phone, `{"type":"unknown","id":"s-6","to":"`+aliceDesk.deviceId+`","envelope":{}}`)
	writePeerRelaySend(t, phone, `{"type":"send","id":"s-7","envelope":{}}`)

	for index, expect := range []string{"s-1", "s-2", "s-3", "s-4", "s-5", "s-6", "s-7"} {
		assert.Equal(t,
			fmt.Sprintf(`{"type":"status","id":"%s","status":"invalid"}`, expect),
			readPeerRelayText(t, phone), "case %d", index+1)
	}
	// Nothing reached the recipient in any of those cases.
	require.NoError(t, desk.SetReadDeadline(time.Now().Add(300*time.Millisecond)))
	_, _, err := desk.ReadMessage()
	assert.Error(t, err, "the recipient must not see invalid frames")
	require.NoError(t, desk.SetReadDeadline(time.Time{}))

	// Frames without a correlatable relay id cannot be answered, so they close
	// the connection: garbage JSON, and valid JSON with a missing id.
	for _, frame := range []string{
		`{not json`,
		`{"type":"send","to":"` + aliceDesk.deviceId + `","envelope":{}}`,
	} {
		violator := mustDialPeerRelay(t, server, aliceToken, alicePhone.deviceId)
		writePeerRelaySend(t, violator, frame)
		require.NoError(t, violator.SetReadDeadline(time.Now().Add(3*time.Second)))
		_, _, err := violator.ReadMessage()
		assert.Error(t, err, "frame %q must end the connection", frame)
		closeErr, ok := err.(*websocket.CloseError)
		if assert.True(t, ok, "the close should be a protocol close, got %v", err) {
			assert.Contains(t, []int{websocket.CloseInvalidFramePayloadData, websocket.ClosePolicyViolation}, closeErr.Code)
		}
		_ = violator.Close()
	}
}

func TestPeerRelayAuthenticationAndRegistration(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-auth-alice")
	alicePhone := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, alicePhone, "Alice Phone")

	// No credential and an invalid credential are unauthorized before upgrade.
	_, response, err := dialPeerRelay(t, server, "", alicePhone.deviceId)
	require.Error(t, err)
	assert.Equal(t, http.StatusUnauthorized, response.StatusCode)
	_, response, err = dialPeerRelay(t, server, "not-a-real-token", alicePhone.deviceId)
	require.Error(t, err)
	assert.Equal(t, http.StatusUnauthorized, response.StatusCode)

	// A personal access token is not a paired-device credential: the route is
	// session-only, matching the rest of the peer surface.
	suffix, err := common.GenerateRandomCharsKey(43)
	require.NoError(t, err)
	rawPAT := model.AccessTokenPrefix + suffix
	pat := model.UserAccessToken{
		Name:      "relay-test-pat",
		TokenHash: model.AccessTokenFingerprint(rawPAT),
		TokenHint: model.AccessTokenHint(rawPAT),
	}
	require.NoError(t, pat.SetScopes([]string{"profile:read"}))
	require.NoError(t, model.CreateUserAccessToken(alice.Id, &pat, service.AccessTokenMaxPerUser))
	_, response, err = dialPeerRelay(t, server, rawPAT, alicePhone.deviceId)
	require.Error(t, err)
	assert.Equal(t, http.StatusForbidden, response.StatusCode)

	// A session holder connecting as an unregistered or malformed device is
	// refused with the peer error shape, never upgraded.
	otherDevice := newPeerDirectoryTestDevice(t)
	for _, deviceId := range []string{otherDevice.deviceId, "peer-not-hex", ""} {
		_, response, err = dialPeerRelay(t, server, aliceToken, deviceId)
		require.Error(t, err, "device %q must not upgrade", deviceId)
		assert.Equal(t, http.StatusBadRequest, response.StatusCode)
	}

	// The genuine pair upgrades.
	conn := mustDialPeerRelay(t, server, aliceToken, alicePhone.deviceId)
	_ = conn.Close()
}

func TestPeerRelayConnectionBounds(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-cap-alice")

	// One device, one live connection: a reconnect replaces the stale one,
	// which the hub closes instead of leaking.
	staleDevice := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, staleDevice, "Stale Desktop")
	first := mustDialPeerRelay(t, server, aliceToken, staleDevice.deviceId)
	second := mustDialPeerRelay(t, server, aliceToken, staleDevice.deviceId)
	require.NoError(t, first.SetReadDeadline(time.Now().Add(3*time.Second)))
	_, _, err := first.ReadMessage()
	assert.Error(t, err, "the replaced connection must be closed")

	// Frames route to the live replacement.
	phoneDevice := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, phoneDevice, "Phone")
	phone := mustDialPeerRelay(t, server, aliceToken, phoneDevice.deviceId)
	writePeerRelaySend(t, phone, peerRelayFrameJSON("cap-1", staleDevice.deviceId, `{"x":1}`))
	assert.Equal(t,
		`{"type":"frame","from":"`+phoneDevice.deviceId+`","envelope":{"x":1}}`,
		readPeerRelayText(t, second), "the replacement receives the frame")
	assert.Equal(t,
		`{"type":"status","id":"cap-1","status":"delivered"}`,
		readPeerRelayText(t, phone))

	// The account connection cap refuses additional connections before the
	// upgrade and frees slots as connections end.
	devices := make([]peerDirectoryTestDevice, 0, peerRelayMaxConnectionsPerAccount)
	conns := make([]*websocket.Conn, 0)
	// Two slots are already taken by the replacement and the phone.
	liveCount := 2
	for len(devices) < peerRelayMaxConnectionsPerAccount-liveCount {
		device := newPeerDirectoryTestDevice(t)
		registerPeerRelayDevice(t, alice.Id, device, fmt.Sprintf("device-%d", len(devices)))
		devices = append(devices, device)
		conns = append(conns, mustDialPeerRelay(t, server, aliceToken, device.deviceId))
	}
	overflow := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, overflow, "overflow")
	_, response, err := dialPeerRelay(t, server, aliceToken, overflow.deviceId)
	require.Error(t, err, "the 17th connection must be refused")
	assert.Equal(t, http.StatusBadRequest, response.StatusCode, "the refusal is a real error status a websocket client can read")

	require.NoError(t, conns[0].Close())
	var freed *websocket.Conn
	require.Eventually(t, func() bool {
		conn, _, dialErr := dialPeerRelay(t, server, aliceToken, overflow.deviceId)
		if dialErr != nil {
			return false
		}
		freed = conn
		return true
	}, 3*time.Second, 50*time.Millisecond, "closing one connection must free its slot")
	_ = freed.Close()
	for _, conn := range conns[1:] {
		_ = conn.Close()
	}
	_ = second.Close()
	_ = phone.Close()
}

func TestPeerRelayFrameRateLimit(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-rate-alice")
	phoneDevice := newPeerDirectoryTestDevice(t)
	deskDevice := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, phoneDevice, "Phone")
	registerPeerRelayDevice(t, alice.Id, deskDevice, "Desktop")

	phone := mustDialPeerRelay(t, server, aliceToken, phoneDevice.deviceId)

	// The desktop stays offline so every frame is cheap. Writes and reads are
	// interleaved, so the sender's own status queue never fills and the only
	// refusals left are the frame-rate limit itself: the connection burst
	// allowance is 64 frames at 32 per second, so a fast loopback ping-pong
	// must overflow into invalid statuses. The assertion is time-dependent by
	// nature — zero invalid answers would need several seconds of wall time
	// for a few hundred loopback round trips.
	invalid, offline, delivered, other := 0, 0, 0, 0
	const total = 320
	for index := range total {
		writePeerRelaySend(t, phone, peerRelayFrameJSON(fmt.Sprintf("rl-%d", index), deskDevice.deviceId, `{"x":1}`))
		status := readPeerRelayText(t, phone)
		switch {
		case strings.Contains(status, `"invalid"`):
			invalid++
		case strings.Contains(status, `"offline"`):
			offline++
		case strings.Contains(status, `"delivered"`):
			delivered++
		default:
			other++
		}
	}
	assert.Zero(t, delivered, "the offline desktop cannot receive")
	assert.Zero(t, other, "every answer stays in the closed status set")
	assert.Positive(t, invalid, "exceeding the per-connection frame rate must be refused (invalid=%d offline=%d)", invalid, offline)
	assert.Equal(t, total, invalid+offline, "every frame gets exactly one terminal status")
}

// TestPeerRelayCapabilitiesDeclaration covers the capabilities frame: it is
// the connection's first outbound frame exactly when the push pipeline is
// armed, and absent entirely when it is not — silence is the protocol's
// undeclared shape, and the desktop reads both the same way.
func TestPeerRelayCapabilitiesDeclaration(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-capab-alice")
	alicePhone := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, alicePhone, "Alice Phone")

	// Without a pipeline no capabilities frame exists at all: the connection
	// goes straight to silence.
	conn := mustDialPeerRelay(t, server, aliceToken, alicePhone.deviceId)
	require.NoError(t, conn.SetReadDeadline(time.Now().Add(300*time.Millisecond)))
	_, _, err := conn.ReadMessage()
	require.Error(t, err, "an unconfigured server must not send capabilities")
	assert.True(t, strings.Contains(err.Error(), "timeout"), "the silence is a read timeout, got: %v", err)
	_ = conn.Close()

	// Arm the pipeline the way main() does and the frame arrives first.
	previousPipeline := service.PeerPush
	key, keyErr := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, keyErr)
	service.PeerPush = service.NewPeerPushService("K", "T", "topic", key, "https://unused", "https://unused", nil)
	t.Cleanup(func() { service.PeerPush = previousPipeline })

	conn = mustDialPeerRelay(t, server, aliceToken, alicePhone.deviceId)
	assert.Equal(t, `{"type":"capabilities","push":true}`, readPeerRelayText(t, conn))
	// The relay id vocabulary still works after it.
	writePeerRelaySend(t, conn, peerRelayFrameJSON("cap-after-1", alicePhone.deviceId, `{"x":1}`))
	assert.Equal(t,
		`{"type":"frame","from":"`+alicePhone.deviceId+`","envelope":{"x":1}}`,
		readPeerRelayText(t, conn))
}

// TestPeerRelayPushHintConsumption covers the hint frame end to end: a valid
// hint leaves the host as an APNs delivery carrying the category and count,
// malformed hints are dropped silently without costing the connection, and
// the frame never gets a status answer.
func TestPeerRelayPushHintConsumption(t *testing.T) {
	setupPeerRelayTest(t)
	server := newPeerRelayServer(t)
	alice, aliceToken := newPeerRelayUser(t, "relay-hint-alice")
	aliceDesk := newPeerDirectoryTestDevice(t)
	alicePhone := newPeerDirectoryTestDevice(t)
	registerPeerRelayDevice(t, alice.Id, aliceDesk, "Alice Desktop")
	registerPeerRelayDevice(t, alice.Id, alicePhone, "Alice Phone")

	require.NoError(t, i18n.Init())

	// Arm the pipeline against a capturing APNs double.
	fake := newPeerRelayFakeApns(t)
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	previousPipeline := service.PeerPush
	service.PeerPush = service.NewPeerPushService("K", "T", "topic", key, fake.server.URL, fake.server.URL, fake.server.Client())
	t.Cleanup(func() { service.PeerPush = previousPipeline })

	// The phone registers its APNs token.
	phoneToken := strings.Repeat("ab", 32)
	require.NoError(t, model.UpsertPeerPushRegistration(alice.Id, &model.PeerPushRegistration{
		DeviceId:    alicePhone.deviceId,
		Platform:    model.PeerPushPlatformAPNs,
		PushToken:   phoneToken,
		Environment: model.PeerPushEnvironmentProduction,
	}, common.GetTimestamp()))

	desk := mustDialPeerRelay(t, server, aliceToken, aliceDesk.deviceId)
	// The capabilities frame is what told the desktop hints are welcome.
	assert.Equal(t, `{"type":"capabilities","push":true}`, readPeerRelayText(t, desk))

	writePeerRelaySend(t, desk, `{"type":"push-hint","to":"`+alicePhone.deviceId+`","category":"approval-pending","count":3}`)
	captured := fake.next(t)
	assert.Equal(t, "/3/device/"+phoneToken, captured.path)
	assert.Contains(t, string(captured.body), `"category":"approval-pending"`)
	assert.Contains(t, string(captured.body), `"count":3`)

	// Malformed hints are silent: no status, no close, no delivery. The
	// categories outside the closed set are exactly where content would try
	// to leak in.
	for _, frame := range []string{
		`{"type":"push-hint","to":"` + alicePhone.deviceId + `","category":"bot-flux-finished","count":1}`,
		`{"type":"push-hint","to":"` + alicePhone.deviceId + `","category":"approval-pending","count":0}`,
		`{"type":"push-hint","to":"` + alicePhone.deviceId + `","category":"approval-pending"}`,
		`{"type":"push-hint","to":"not-a-device","category":"approval-pending","count":1}`,
		`{"type":"push-hint","category":"approval-pending","count":1}`,
		`{"type":"push-hint","to":"` + alicePhone.deviceId + `","category":"approval-pending","count":"three"}`,
	} {
		writePeerRelaySend(t, desk, frame)
	}
	fake.expectNone(t, 300*time.Millisecond)

	// The hint channel answers nothing. Websocket frames are ordered, so the
	// proof needs no negative read: the malformed hints went in before this
	// ordinary send, and any answer to them — even an invalid status — would
	// have to arrive before the send's own answer. The first frame out being
	// the send's status is the silence, and its existence is the connection
	// still being alive.
	writePeerRelaySend(t, desk, peerRelayFrameJSON("hint-alive", alicePhone.deviceId, `{"x":1}`))
	assert.Equal(t,
		`{"type":"status","id":"hint-alive","status":"offline"}`,
		readPeerRelayText(t, desk), "hints answer nothing and malformed ones must not cost the connection")
}

type peerRelayCapturedApns struct {
	path string
	body []byte
}

type peerRelayFakeApns struct {
	server   *httptest.Server
	requests chan peerRelayCapturedApns
}

func newPeerRelayFakeApns(t *testing.T) *peerRelayFakeApns {
	t.Helper()
	fake := &peerRelayFakeApns{requests: make(chan peerRelayCapturedApns, 16)}
	fake.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		assert.NoError(t, err)
		fake.requests <- peerRelayCapturedApns{path: r.URL.Path, body: body}
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(fake.server.Close)
	return fake
}

func (fake *peerRelayFakeApns) next(t *testing.T) peerRelayCapturedApns {
	t.Helper()
	select {
	case captured := <-fake.requests:
		return captured
	case <-time.After(3 * time.Second):
		t.Fatal("no APNs request arrived")
		return peerRelayCapturedApns{}
	}
}

func (fake *peerRelayFakeApns) expectNone(t *testing.T, within time.Duration) {
	t.Helper()
	select {
	case captured := <-fake.requests:
		t.Fatalf("an unexpected APNs request arrived: %s", captured.path)
	case <-time.After(within):
	}
}
