package controller

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
)

// The peer directory endpoints (C3.2). Every handler here sees public keys
// and opaque ciphertext only; no plaintext resource, blueprint, or room
// payload ever reaches the gateway, and nothing in this file logs a request
// body.

const peerDisplayNameMaxRunes = 64

var peerAvatarShapes = map[string]struct{}{
	"circle": {}, "square": {}, "clover": {}, "bean": {},
	"leaf": {}, "gem": {}, "ghost": {}, "dome": {},
}

var peerAvatarColors = map[string]struct{}{
	"ink": {}, "sky": {}, "sea": {}, "teal": {}, "green": {},
	"violet": {}, "rose": {}, "red": {}, "orange": {}, "brown": {},
}

type peerDeviceRequest struct {
	Ed25519Pubkey string `json:"ed25519_pubkey"`
	X25519Pubkey  string `json:"x25519_pubkey"`
	DisplayName   string `json:"display_name"`
	AvatarShape   string `json:"avatar_shape"`
	AvatarColor   string `json:"avatar_color"`
}

type peerInviteAcceptRequest struct {
	Token string `json:"token"`
}

type peerEnvelopeRequest struct {
	EnvelopeId        string `json:"envelope_id"`
	SenderDeviceId    string `json:"sender_device_id"`
	RecipientUserId   int    `json:"recipient_user_id"`
	RecipientDeviceId string `json:"recipient_device_id"`
	Ciphertext        string `json:"ciphertext"`
	ByteSize          int64  `json:"byte_size"`
}

type peerEnvelopeAckRequest struct {
	Signature string `json:"signature"`
}

// peerApiError maps the directory's typed refusals onto stable codes the
// desktop can branch on. Enumeration-sensitive refusals stay generic: an
// unknown invite, an expired one, and one already used are one answer.
func peerApiError(c *gin.Context, err error) {
	peerApiErrorStatus(c, http.StatusOK, err)
}

// peerApiErrorStatus answers a peer refusal with a caller-chosen HTTP status.
// The REST peer endpoints keep the legacy HTTP-200 error shape their clients
// already parse; a websocket endpoint cannot express a refusal that way —
// its clients only ever see a real HTTP response when the upgrade fails — so
// the relay refuses with real error statuses and the same stable PEER_ codes.
func peerApiErrorStatus(c *gin.Context, status int, err error) {
	code := ""
	switch {
	case errors.Is(err, model.ErrPeerDeviceInvalid):
		code = "PEER_DEVICE_INVALID"
	case errors.Is(err, model.ErrPeerInviteUnavailable):
		code = "PEER_INVITE_UNAVAILABLE"
	case errors.Is(err, model.ErrPeerFriendNotFound):
		code = "PEER_FRIEND_NOT_FOUND"
	case errors.Is(err, model.ErrPeerDropboxRecipientUnavailable):
		code = "PEER_DROPBOX_RECIPIENT_UNAVAILABLE"
	case errors.Is(err, model.ErrPeerDropboxFull):
		code = "PEER_DROPBOX_FULL"
	case errors.Is(err, model.ErrPeerDropboxEnvelopeNotFound):
		code = "PEER_DROPBOX_ENVELOPE_NOT_FOUND"
	case errors.Is(err, model.ErrPeerDropboxAckInvalid):
		code = "PEER_DROPBOX_ACK_INVALID"
	case errors.Is(err, model.ErrPeerRequestInvalid):
		code = "PEER_REQUEST_INVALID"
	}
	if code == "" {
		common.ApiError(c, err)
		return
	}
	common.ApiErrorStatus(c, status, err, gin.H{"code": code})
}

// ListPeerDevices lists the caller's registered peer devices.
func ListPeerDevices(c *gin.Context) {
	devices, err := model.ListPeerDevices(c.GetInt("id"))
	if err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"devices": devices})
}

// UpsertPeerDevice registers or refreshes one device of the caller. The
// device id must hash to the presented Ed25519 key, so a caller cannot
// register an identity it does not hold.
func UpsertPeerDevice(c *gin.Context) {
	var request peerDeviceRequest
	if err := common.DecodeJson(c.Request.Body, &request); err != nil {
		peerApiError(c, model.ErrPeerDeviceInvalid)
		return
	}
	request.DisplayName = strings.TrimSpace(request.DisplayName)
	if request.DisplayName == "" ||
		utf8.RuneCountInString(request.DisplayName) > peerDisplayNameMaxRunes ||
		strings.ContainsAny(request.DisplayName, "\r\n") {
		peerApiError(c, model.ErrPeerDeviceInvalid)
		return
	}
	if _, ok := peerAvatarShapes[request.AvatarShape]; !ok {
		peerApiError(c, model.ErrPeerDeviceInvalid)
		return
	}
	if _, ok := peerAvatarColors[request.AvatarColor]; !ok {
		peerApiError(c, model.ErrPeerDeviceInvalid)
		return
	}
	device := model.PeerDevice{
		DeviceId:      c.Param("device_id"),
		Ed25519Pubkey: request.Ed25519Pubkey,
		X25519Pubkey:  request.X25519Pubkey,
		DisplayName:   request.DisplayName,
		AvatarShape:   request.AvatarShape,
		AvatarColor:   request.AvatarColor,
	}
	if err := model.UpsertPeerDevice(c.GetInt("id"), &device, common.GetTimestamp()); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, device)
}

// DeletePeerDevice removes one device of the caller.
func DeletePeerDevice(c *gin.Context) {
	if err := model.DeletePeerDevice(c.GetInt("id"), c.Param("device_id")); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"deleted": true})
}

// CreatePeerInvite mints one single-use invite token. Only its hash is
// stored; the token itself exists only in this response.
func CreatePeerInvite(c *gin.Context) {
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		peerApiError(c, err)
		return
	}
	token := base64.RawURLEncoding.EncodeToString(tokenBytes)
	digest := sha256.Sum256([]byte(token))
	now := common.GetTimestamp()
	expiresAt := now + model.PeerInviteTTLSeconds
	if err := model.CreatePeerInvite(c.GetInt("id"), hex.EncodeToString(digest[:]), now, expiresAt); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"token": token, "expires_at": expiresAt})
}

// AcceptPeerInvite consumes one invite token and creates the friendship.
func AcceptPeerInvite(c *gin.Context) {
	var request peerInviteAcceptRequest
	if err := common.DecodeJson(c.Request.Body, &request); err != nil || strings.TrimSpace(request.Token) == "" {
		peerApiError(c, model.ErrPeerInviteUnavailable)
		return
	}
	digest := sha256.Sum256([]byte(strings.TrimSpace(request.Token)))
	if err := model.AcceptPeerInvite(hex.EncodeToString(digest[:]), c.GetInt("id"), common.GetTimestamp()); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"accepted": true})
}

// ListPeerFriends lists the caller's friends and their public devices.
func ListPeerFriends(c *gin.Context) {
	friends, err := model.ListPeerFriends(c.GetInt("id"))
	if err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"friends": friends})
}

// DeletePeerFriend removes a friendship and every pending envelope between
// the two accounts.
func DeletePeerFriend(c *gin.Context) {
	friendUserId, err := strconv.Atoi(c.Param("user_id"))
	if err != nil || friendUserId <= 0 {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	if err := model.DeletePeerFriend(c.GetInt("id"), friendUserId); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"deleted": true})
}

// PutPeerDropboxEnvelope stores one end-to-end encrypted envelope for an
// offline friend. The gateway validates shape, ownership, friendship, and
// quota — never content.
func PutPeerDropboxEnvelope(c *gin.Context) {
	var request peerEnvelopeRequest
	if err := common.DecodeJson(c.Request.Body, &request); err != nil {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	if !validPeerEnvelopeId(request.EnvelopeId) ||
		!validPeerDeviceIdShape(request.SenderDeviceId) ||
		!validPeerDeviceIdShape(request.RecipientDeviceId) ||
		request.RecipientUserId <= 0 ||
		request.ByteSize <= 0 ||
		request.ByteSize > model.PeerDropboxMaxEnvelopeBytes {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	ciphertext, err := base64.StdEncoding.DecodeString(request.Ciphertext)
	if err != nil || len(ciphertext) == 0 || len(ciphertext) > model.PeerDropboxMaxEnvelopeBytes {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	now := common.GetTimestamp()
	envelope := model.PeerDropboxEnvelope{
		EnvelopeId:        request.EnvelopeId,
		SenderUserId:      c.GetInt("id"),
		SenderDeviceId:    request.SenderDeviceId,
		RecipientUserId:   request.RecipientUserId,
		RecipientDeviceId: request.RecipientDeviceId,
		Ciphertext:        request.Ciphertext,
		ByteSize:          request.ByteSize,
	}
	if err := model.PutPeerDropboxEnvelope(&envelope, now); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{
		"envelope_id": request.EnvelopeId,
		"expires_at":  now + model.PeerDropboxTTLSeconds,
	})
}

// ListPeerDropboxEnvelopes lists the caller's pending envelopes. Expired
// ones are physically deleted first.
func ListPeerDropboxEnvelopes(c *gin.Context) {
	envelopes, err := model.ListPeerDropboxEnvelopes(c.GetInt("id"), common.GetTimestamp())
	if err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"envelopes": envelopes})
}

// AckPeerDropboxEnvelope verifies the recipient device's signed receipt and
// then physically deletes the ciphertext (SC15).
func AckPeerDropboxEnvelope(c *gin.Context) {
	var request peerEnvelopeAckRequest
	if err := common.DecodeJson(c.Request.Body, &request); err != nil || request.Signature == "" {
		peerApiError(c, model.ErrPeerDropboxAckInvalid)
		return
	}
	if err := model.AckPeerDropboxEnvelope(
		c.GetInt("id"),
		c.Param("envelope_id"),
		request.Signature,
		common.GetTimestamp(),
	); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"deleted": true})
}

// validPeerEnvelopeId accepts the client's opaque envelope handle.
func validPeerEnvelopeId(id string) bool {
	if len(id) < 8 || len(id) > 64 {
		return false
	}
	for _, r := range id {
		if (r < 'a' || r > 'z') && (r < 'A' || r > 'Z') && (r < '0' || r > '9') && r != '-' && r != '_' {
			return false
		}
	}
	return true
}

// validPeerDeviceIdShape checks the self-certifying id format. The key
// binding itself is verified where the device is stored.
func validPeerDeviceIdShape(id string) bool {
	hexPart, ok := strings.CutPrefix(id, model.PeerDeviceIdPrefix)
	if !ok || len(hexPart) != model.PeerDeviceIdHexLength {
		return false
	}
	for _, r := range hexPart {
		if (r < '0' || r > '9') && (r < 'a' || r > 'f') {
			return false
		}
	}
	return true
}
