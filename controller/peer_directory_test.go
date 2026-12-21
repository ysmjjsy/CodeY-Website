package controller

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

type peerDirectoryTestDevice struct {
	deviceId  string
	edPublic  ed25519.PublicKey
	edPrivate ed25519.PrivateKey
	xPublic   []byte
}

func newPeerDirectoryTestDevice(t *testing.T) peerDirectoryTestDevice {
	t.Helper()
	public, private, err := ed25519.GenerateKey(rand.Reader)
	require.NoError(t, err)
	xPublic := make([]byte, 32)
	_, err = rand.Read(xPublic)
	require.NoError(t, err)
	return peerDirectoryTestDevice{
		deviceId:  model.PeerDeviceIdFor(public),
		edPublic:  public,
		edPrivate: private,
		xPublic:   xPublic,
	}
}

func (device peerDirectoryTestDevice) request(displayName string) map[string]any {
	return map[string]any{
		"ed25519_pubkey": base64.StdEncoding.EncodeToString(device.edPublic),
		"x25519_pubkey":  base64.StdEncoding.EncodeToString(device.xPublic),
		"display_name":   displayName,
		"avatar_shape":   "circle",
		"avatar_color":   "ink",
	}
}

type peerTestResponse struct {
	Success bool           `json:"success"`
	Message string         `json:"message"`
	Code    string         `json:"code"`
	Data    map[string]any `json:"data"`
	RawData []byte         `json:"-"`
}

func setupPeerDirectoryControllerTest(t *testing.T) {
	t.Helper()
	previousDB := model.DB
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(
		&model.User{}, &model.PeerDevice{}, &model.PeerFriendship{},
		&model.PeerInviteToken{}, &model.PeerDropboxEnvelope{},
	))
	model.DB = db
	gin.SetMode(gin.TestMode)
	t.Cleanup(func() {
		model.DB = previousDB
	})
}

func createPeerControllerUser(t *testing.T, username string) *model.User {
	t.Helper()
	user := &model.User{
		Username: username, Password: "unused", Role: common.RoleCommonUser,
		Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: username,
	}
	require.NoError(t, model.DB.Create(user).Error)
	return user
}

func callPeerHandler(t *testing.T, handler gin.HandlerFunc, userID int, params gin.Params, body any) *httptest.ResponseRecorder {
	t.Helper()
	var reader io.Reader = http.NoBody
	if body != nil {
		data, err := common.Marshal(body)
		require.NoError(t, err)
		reader = bytes.NewReader(data)
	}
	recorder := httptest.NewRecorder()
	context, _ := gin.CreateTestContext(recorder)
	context.Request = httptest.NewRequest(http.MethodPost, "/", reader)
	context.Request.Header.Set("Content-Type", "application/json")
	context.Params = params
	if userID > 0 {
		context.Set("id", userID)
	}
	handler(context)
	return recorder
}

func decodePeerResponse(t *testing.T, recorder *httptest.ResponseRecorder) peerTestResponse {
	t.Helper()
	var response peerTestResponse
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &response))
	return response
}

func TestPeerDirectoryEndpointsRoundTrip(t *testing.T) {
	setupPeerDirectoryControllerTest(t)
	alice := createPeerControllerUser(t, "peer-http-alice")
	bob := createPeerControllerUser(t, "peer-http-bob")
	aliceDevice := newPeerDirectoryTestDevice(t)
	bobDevice := newPeerDirectoryTestDevice(t)

	// Registration binds the id to the key: a mismatched id is refused.
	mismatched := callPeerHandler(t, UpsertPeerDevice, alice.Id,
		gin.Params{{Key: "device_id", Value: bobDevice.deviceId}}, aliceDevice.request("Alice MacBook"))
	response := decodePeerResponse(t, mismatched)
	assert.False(t, response.Success)
	assert.Equal(t, "PEER_DEVICE_INVALID", response.Code)

	registered := callPeerHandler(t, UpsertPeerDevice, alice.Id,
		gin.Params{{Key: "device_id", Value: aliceDevice.deviceId}}, aliceDevice.request("Alice MacBook"))
	assert.True(t, decodePeerResponse(t, registered).Success)
	registered = callPeerHandler(t, UpsertPeerDevice, bob.Id,
		gin.Params{{Key: "device_id", Value: bobDevice.deviceId}}, bobDevice.request("Bob PC"))
	assert.True(t, decodePeerResponse(t, registered).Success)

	// Invite mint and accept.
	inviteRecorder := callPeerHandler(t, CreatePeerInvite, alice.Id, nil, nil)
	invite := decodePeerResponse(t, inviteRecorder)
	require.True(t, invite.Success)
	token, _ := invite.Data["token"].(string)
	require.NotEmpty(t, token)

	accepted := callPeerHandler(t, AcceptPeerInvite, bob.Id, nil, map[string]any{"token": token})
	assert.True(t, decodePeerResponse(t, accepted).Success)
	replayed := callPeerHandler(t, AcceptPeerInvite, bob.Id, nil, map[string]any{"token": token})
	replayResponse := decodePeerResponse(t, replayed)
	assert.False(t, replayResponse.Success)
	assert.Equal(t, "PEER_INVITE_UNAVAILABLE", replayResponse.Code)

	friendsRecorder := callPeerHandler(t, ListPeerFriends, alice.Id, nil, nil)
	friendsResponse := decodePeerResponse(t, friendsRecorder)
	require.True(t, friendsResponse.Success)

	// One opaque envelope with a plaintext sentinel that must never surface.
	plaintext := "HTTP-ROUNDTRIP-PLAINTEXT-SENTINEL"
	ciphertext := append([]byte("sealed:"), []byte("7c1d9a3b")...)
	ciphertext = append(ciphertext, []byte(plaintext[len(plaintext)-8:])...)
	envelopeId := "drop-http-0001"
	sent := callPeerHandler(t, PutPeerDropboxEnvelope, alice.Id, nil, map[string]any{
		"envelope_id":         envelopeId,
		"sender_device_id":    aliceDevice.deviceId,
		"recipient_user_id":   bob.Id,
		"recipient_device_id": bobDevice.deviceId,
		"ciphertext":          base64.StdEncoding.EncodeToString(ciphertext),
		"byte_size":           len(ciphertext),
	})
	assert.True(t, decodePeerResponse(t, sent).Success)
	assert.NotContains(t, sent.Body.String(), plaintext)

	// The recipient lists it; the sender never sees it.
	listed := callPeerHandler(t, ListPeerDropboxEnvelopes, bob.Id, nil, nil)
	listedResponse := decodePeerResponse(t, listed)
	require.True(t, listedResponse.Success)
	assert.NotContains(t, listed.Body.String(), plaintext)
	assert.Contains(t, listed.Body.String(), envelopeId)
	notForSender := callPeerHandler(t, ListPeerDropboxEnvelopes, alice.Id, nil, nil)
	assert.NotContains(t, notForSender.Body.String(), envelopeId)

	// A forged receipt is refused; the genuine one deletes the ciphertext.
	ackMessage := model.PeerDropboxAckMessage(envelopeId, ciphertext)
	forged := base64.StdEncoding.EncodeToString(ed25519.Sign(aliceDevice.edPrivate, ackMessage))
	forgedRecorder := callPeerHandler(t, AckPeerDropboxEnvelope, bob.Id,
		gin.Params{{Key: "envelope_id", Value: envelopeId}}, map[string]any{"signature": forged})
	forgedResponse := decodePeerResponse(t, forgedRecorder)
	assert.False(t, forgedResponse.Success)
	assert.Equal(t, "PEER_DROPBOX_ACK_INVALID", forgedResponse.Code)
	var stillStored int64
	require.NoError(t, model.DB.Model(&model.PeerDropboxEnvelope{}).Where("envelope_id = ?", envelopeId).Count(&stillStored).Error)
	assert.Equal(t, int64(1), stillStored)

	genuine := base64.StdEncoding.EncodeToString(ed25519.Sign(bobDevice.edPrivate, ackMessage))
	ackRecorder := callPeerHandler(t, AckPeerDropboxEnvelope, bob.Id,
		gin.Params{{Key: "envelope_id", Value: envelopeId}}, map[string]any{"signature": genuine})
	assert.True(t, decodePeerResponse(t, ackRecorder).Success)
	var remaining int64
	require.NoError(t, model.DB.Model(&model.PeerDropboxEnvelope{}).Where("envelope_id = ?", envelopeId).Count(&remaining).Error)
	assert.Zero(t, remaining)

	// The gateway stores no plaintext anywhere: every column of every peer
	// table is scanned for the sentinel.
	rows := make([]map[string]any, 0)
	for _, table := range []string{"peer_devices", "peer_friendships", "peer_invite_tokens", "peer_dropbox_envelopes"} {
		var tableRows []map[string]any
		require.NoError(t, model.DB.Table(table).Find(&tableRows).Error)
		rows = append(rows, tableRows...)
	}
	serialized, err := common.Marshal(rows)
	require.NoError(t, err)
	assert.NotContains(t, string(serialized), plaintext)

	// Removing the friend drops the friendship in both directions.
	removeRecorder := callPeerHandler(t, DeletePeerFriend, bob.Id,
		gin.Params{{Key: "user_id", Value: fmt.Sprint(alice.Id)}}, nil)
	assert.True(t, decodePeerResponse(t, removeRecorder).Success)
	var friendshipCount int64
	require.NoError(t, model.DB.Model(&model.PeerFriendship{}).Where("user_id IN ?", []int{alice.Id, bob.Id}).Count(&friendshipCount).Error)
	assert.Zero(t, friendshipCount)
}

func TestPeerDropboxRejectsOversizedEnvelope(t *testing.T) {
	setupPeerDirectoryControllerTest(t)
	alice := createPeerControllerUser(t, "peer-size-alice")
	bob := createPeerControllerUser(t, "peer-size-bob")
	aliceDevice := newPeerDirectoryTestDevice(t)
	bobDevice := newPeerDirectoryTestDevice(t)
	require.NoError(t, model.UpsertPeerDevice(alice.Id, &model.PeerDevice{
		DeviceId:      aliceDevice.deviceId,
		Ed25519Pubkey: base64.StdEncoding.EncodeToString(aliceDevice.edPublic),
		X25519Pubkey:  base64.StdEncoding.EncodeToString(aliceDevice.xPublic),
		DisplayName:   "Alice",
		AvatarShape:   "circle",
		AvatarColor:   "ink",
	}, common.GetTimestamp()))
	require.NoError(t, model.UpsertPeerDevice(bob.Id, &model.PeerDevice{
		DeviceId:      bobDevice.deviceId,
		Ed25519Pubkey: base64.StdEncoding.EncodeToString(bobDevice.edPublic),
		X25519Pubkey:  base64.StdEncoding.EncodeToString(bobDevice.xPublic),
		DisplayName:   "Bob",
		AvatarShape:   "square",
		AvatarColor:   "sea",
	}, common.GetTimestamp()))
	digest := sha256.Sum256([]byte("oversize-invite"))
	require.NoError(t, model.CreatePeerInvite(alice.Id, hex.EncodeToString(digest[:]), common.GetTimestamp(), common.GetTimestamp()+model.PeerInviteTTLSeconds))
	require.NoError(t, model.AcceptPeerInvite(hex.EncodeToString(digest[:]), bob.Id, common.GetTimestamp()))

	oversized := make([]byte, model.PeerDropboxMaxEnvelopeBytes+1)
	_, err := rand.Read(oversized)
	require.NoError(t, err)
	recorder := callPeerHandler(t, PutPeerDropboxEnvelope, alice.Id, nil, map[string]any{
		"envelope_id":         "drop-oversized",
		"sender_device_id":    aliceDevice.deviceId,
		"recipient_user_id":   bob.Id,
		"recipient_device_id": bobDevice.deviceId,
		"ciphertext":          base64.StdEncoding.EncodeToString(oversized),
		"byte_size":           len(oversized),
	})
	response := decodePeerResponse(t, recorder)
	assert.False(t, response.Success)
	assert.Equal(t, "PEER_REQUEST_INVALID", response.Code)
}

// TestPeerPushRegistrationEndpoints covers the device push-token endpoints:
// shape validation, the directory-membership requirement, refresh-by-overwrite,
// and the sign-out deletion path.
func TestPeerPushRegistrationEndpoints(t *testing.T) {
	setupPeerDirectoryControllerTest(t)
	require.NoError(t, model.DB.AutoMigrate(&model.PeerPushRegistration{}))
	alice := createPeerControllerUser(t, "peer-push-alice")
	alicePhone := newPeerDirectoryTestDevice(t)
	params := gin.Params{{Key: "device_id", Value: alicePhone.deviceId}}
	tokenHex := strings.Repeat("ab", 32)

	// Registration requires the directory device first.
	orphan := callPeerHandler(t, PutPeerPushRegistration, alice.Id, params, map[string]any{
		"platform": "apns", "push_token": tokenHex, "environment": "production",
	})
	orphanResponse := decodePeerResponse(t, orphan)
	assert.False(t, orphanResponse.Success)
	assert.Equal(t, "PEER_DEVICE_INVALID", orphanResponse.Code)

	require.True(t, decodePeerResponse(t, callPeerHandler(t, UpsertPeerDevice, alice.Id, params, alicePhone.request("Alice Phone"))).Success)

	// Shape validation: unknown platform, malformed token, unknown environment
	// are all the same generic refusal.
	for name, body := range map[string]map[string]any{
		"fcm is not deliverable yet": {"platform": "fcm", "push_token": tokenHex, "environment": "production"},
		"non-hex token":              {"platform": "apns", "push_token": strings.Repeat("zz", 32), "environment": "production"},
		"short token":                {"platform": "apns", "push_token": "abcd", "environment": "production"},
		"unknown environment":        {"platform": "apns", "push_token": tokenHex, "environment": "staging"},
		"empty environment":          {"platform": "apns", "push_token": tokenHex, "environment": ""},
	} {
		recorder := callPeerHandler(t, PutPeerPushRegistration, alice.Id, params, body)
		response := decodePeerResponse(t, recorder)
		assert.False(t, response.Success, name)
		assert.Equal(t, "PEER_REQUEST_INVALID", response.Code, name)
	}
	var stored int64
	require.NoError(t, model.DB.Model(&model.PeerPushRegistration{}).Count(&stored).Error)
	assert.Zero(t, stored, "refused registrations must not reach the table")

	// Register, then refresh with a rotated token in a different environment.
	registered := callPeerHandler(t, PutPeerPushRegistration, alice.Id, params, map[string]any{
		"platform": "apns", "push_token": tokenHex, "environment": "production",
	})
	assert.True(t, decodePeerResponse(t, registered).Success)
	rotated := callPeerHandler(t, PutPeerPushRegistration, alice.Id, params, map[string]any{
		"platform": "apns", "push_token": strings.Repeat("CD", 32), "environment": "sandbox",
	})
	assert.True(t, decodePeerResponse(t, rotated).Success)
	loaded, found, err := model.GetPeerPushRegistration(alice.Id, alicePhone.deviceId, model.PeerPushPlatformAPNs)
	require.NoError(t, err)
	require.True(t, found)
	assert.Equal(t, strings.Repeat("cd", 32), loaded.PushToken, "the token is normalized to lowercase hex")
	assert.Equal(t, "sandbox", loaded.Environment)

	// Sign-out deletes the registration; deleting again is still success.
	deleted := callPeerHandler(t, DeletePeerPushRegistration, alice.Id, params, nil)
	assert.True(t, decodePeerResponse(t, deleted).Success)
	_, found, err = model.GetPeerPushRegistration(alice.Id, alicePhone.deviceId, model.PeerPushPlatformAPNs)
	require.NoError(t, err)
	assert.False(t, found)
	assert.True(t, decodePeerResponse(t, callPeerHandler(t, DeletePeerPushRegistration, alice.Id, params, nil)).Success)

	// Device deletion cascades: re-register, delete the device, and the push
	// registration is gone with it.
	require.True(t, decodePeerResponse(t, callPeerHandler(t, PutPeerPushRegistration, alice.Id, params, map[string]any{
		"platform": "apns", "push_token": tokenHex, "environment": "production",
	})).Success)
	require.True(t, decodePeerResponse(t, callPeerHandler(t, DeletePeerDevice, alice.Id, params, nil)).Success)
	_, found, err = model.GetPeerPushRegistration(alice.Id, alicePhone.deviceId, model.PeerPushPlatformAPNs)
	require.NoError(t, err)
	assert.False(t, found)
}
