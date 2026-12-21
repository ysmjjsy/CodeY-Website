package controller

import (
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/gin-gonic/gin"
)

// The push registration endpoints let a paired device declare where platform
// notifications reach it. The token is routing material, not a credential:
// possession of it buys the ability to send that device a notification and
// nothing else, and the endpoints sit behind the same session authentication
// as the rest of the peer surface. Registration is an overwrite because APNs
// rotates device tokens at its own pleasure; deletion is what device removal
// and sign-out both do.

const (
	// peerPushTokenMinHexLength and peerPushTokenMaxHexLength bound the APNs
	// device token. Today's tokens are 64 lowercase hex characters; the bound
	// is lenient in both directions because Apple has never promised a length
	// and a hardcoded exactness would break the day it grows.
	peerPushTokenMinHexLength = 64
	peerPushTokenMaxHexLength = 512
)

type peerPushRegisterRequest struct {
	Platform    string `json:"platform"`
	PushToken   string `json:"push_token"`
	Environment string `json:"environment"`
}

// validPeerPushTokenShape checks the token is hex of a plausible length. The
// check is shape-only: APNs itself is the sole authority on whether a token
// is live, and it answers that at delivery time.
func validPeerPushTokenShape(token string) bool {
	if len(token) < peerPushTokenMinHexLength || len(token) > peerPushTokenMaxHexLength {
		return false
	}
	for _, r := range token {
		if (r < '0' || r > '9') && (r < 'a' || r > 'f') {
			return false
		}
	}
	return true
}

// PutPeerPushRegistration registers or refreshes the caller device's push
// token. The device must be registered in the directory first: a push
// registration for a device the account does not hold is undeliverable
// routing material and is refused with the directory's own refusal.
func PutPeerPushRegistration(c *gin.Context) {
	var request peerPushRegisterRequest
	if err := common.DecodeJson(c.Request.Body, &request); err != nil {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	// APNs is the only delivery implementation today. The platform vocabulary
	// is open at the storage layer so FCM arrives without a migration, but a
	// registration the pipeline can never deliver is noise, so it is refused
	// here rather than stored.
	if request.Platform != model.PeerPushPlatformAPNs {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	token := strings.ToLower(strings.TrimSpace(request.PushToken))
	if !validPeerPushTokenShape(token) {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	if request.Environment != model.PeerPushEnvironmentProduction &&
		request.Environment != model.PeerPushEnvironmentSandbox {
		peerApiError(c, model.ErrPeerRequestInvalid)
		return
	}
	deviceId := c.Param("device_id")
	if !validPeerDeviceIdShape(deviceId) {
		peerApiError(c, model.ErrPeerDeviceInvalid)
		return
	}
	registration := model.PeerPushRegistration{
		DeviceId:    deviceId,
		Platform:    request.Platform,
		PushToken:   token,
		Environment: request.Environment,
	}
	if err := model.UpsertPeerPushRegistration(c.GetInt("id"), &registration, common.GetTimestamp()); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"registered": true})
}

// DeletePeerPushRegistration removes every push registration of the caller
// device. Sign-out and token rotation both use it; deleting what does not
// exist is success, because the desired end state is the same either way.
func DeletePeerPushRegistration(c *gin.Context) {
	deviceId := c.Param("device_id")
	if !validPeerDeviceIdShape(deviceId) {
		peerApiError(c, model.ErrPeerDeviceInvalid)
		return
	}
	if err := model.DeletePeerPushRegistrations(c.GetInt("id"), deviceId); err != nil {
		peerApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"deleted": true})
}
