package controller

import (
	"errors"
	"net/http"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const desktopAuthDeviceNameMaxRunes = 64

// StartDesktopAuth opens a browser authorization request (§5.3). The desktop
// keeps poll_token (the bearer secret) and shows user_code or opens verify_url.
func StartDesktopAuth(c *gin.Context) {
	setAuthNoStore(c)
	var req dto.DesktopAuthStartRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	req.InstallationId = strings.TrimSpace(req.InstallationId)
	req.DeviceName = strings.TrimSpace(req.DeviceName)
	if req.InstallationId == "" || len(req.InstallationId) > 128 || utf8.RuneCountInString(req.DeviceName) > desktopAuthDeviceNameMaxRunes {
		writeCloudInvalidParams(c)
		return
	}
	if req.DeviceName == "" {
		req.DeviceName = "CodeY Desktop"
	}
	now := common.GetTimestamp()
	_, userCode, pollToken, err := model.CreateDesktopAuthRequest(req.InstallationId, req.DeviceName, c.ClientIP(), now)
	if err != nil {
		writeDesktopAuthInternalError(c, err)
		return
	}
	common.ApiSuccess(c, dto.DesktopAuthStartResponse{
		UserCode:  userCode,
		PollToken: pollToken,
		VerifyUrl: desktopAuthVerifyUrl(userCode),
		ExpiresIn: constant.DesktopAuthRequestTTLSeconds,
		Interval:  constant.DesktopAuthPollIntervalSeconds,
	})
}

// desktopAuthVerifyUrl prefers the configured public site address so the
// desktop can open the page with the system browser; a relative path is the
// fallback when the site address has not been configured yet.
func desktopAuthVerifyUrl(userCode string) string {
	path := "/desktop/authorize?code=" + url.QueryEscape(userCode)
	base := strings.TrimRight(strings.TrimSpace(system_setting.ServerAddress), "/")
	if base == "" {
		return path
	}
	return base + path
}

// PollDesktopAuth is polled by the desktop until the request settles. Pending
// states answer success with a status; claiming an approved request is a
// single atomic approved -> consumed update that also issues the session.
func PollDesktopAuth(c *gin.Context) {
	setAuthNoStore(c)
	var req dto.DesktopAuthPollRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	pollToken := strings.TrimSpace(req.PollToken)
	if pollToken == "" || len(pollToken) > 128 {
		writeDesktopAuthInvalid(c)
		return
	}
	now := common.GetTimestamp()
	request, err := model.FindDesktopAuthByPollToken(pollToken)
	if err != nil {
		if errors.Is(err, model.ErrDesktopAuthInvalid) {
			writeDesktopAuthInvalid(c)
			return
		}
		writeDesktopAuthInternalError(c, err)
		return
	}
	switch model.EffectiveDesktopAuthStatus(request, now) {
	case constant.DesktopAuthStatusPending:
		common.ApiSuccess(c, gin.H{"status": constant.DesktopAuthStatusPending})
	case constant.DesktopAuthStatusDenied:
		common.ApiSuccess(c, gin.H{"status": constant.DesktopAuthStatusDenied})
	case constant.DesktopAuthStatusApproved:
		claimed, err := model.ClaimDesktopAuthRequest(pollToken, now)
		if err != nil {
			writeDesktopAuthInternalError(c, err)
			return
		}
		if claimed == nil {
			// Another poll claimed it first or the window closed.
			common.ApiSuccess(c, gin.H{"status": constant.DesktopAuthStatusExpired})
			return
		}
		issueDesktopAuthSession(c, claimed)
	default:
		// expired, consumed (replay) and unknown states all mean the same to
		// the desktop: this login attempt is over and a new one is needed.
		common.ApiSuccess(c, gin.H{"status": constant.DesktopAuthStatusExpired})
	}
}

// issueDesktopAuthSession turns an approved request into the same session a
// password login issues. The session is bound to the approver's authentication
// version captured at approval time.
func issueDesktopAuthSession(c *gin.Context, claimed *model.DesktopAuthRequest) {
	user, err := model.GetUserById(claimed.UserId, false)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeDesktopAuthInvalid(c)
			return
		}
		writeDesktopAuthInternalError(c, err)
		return
	}
	if user.Status != common.UserStatusEnabled {
		common.ApiErrorT(c, "User has been banned")
		return
	}
	currentUser, err := model.GetSelfUserById(user.Id)
	if err != nil {
		writeDesktopAuthInternalError(c, err)
		return
	}
	bundle, err := service.CreateLoginSessionAtAuthVersion(
		user.Id,
		claimed.ApprovedAuthVersion,
		"desktop_authorize",
		c.ClientIP(),
		c.Request.UserAgent(),
	)
	if err != nil {
		writeAuthSessionError(c, err)
		return
	}
	c.Set("login_method", "desktop_authorize")
	model.UpdateUserLastLoginAt(currentUser.Id)
	service.WriteRefreshCookie(c, bundle.RefreshToken)
	setAuthNoStore(c)
	recordLoginAudit(currentUser, c)
	c.JSON(http.StatusOK, gin.H{
		"message": "",
		"success": true,
		"data": gin.H{
			"status":            constant.DesktopAuthStatusApproved,
			"access_token":      bundle.AccessToken,
			"token_type":        bundle.TokenType,
			"access_expires_at": bundle.AccessExpiresAt,
			"session":           bundle.Session,
			"user":              buildSelfUserData(currentUser),
		},
	})
}

// DesktopAuthPending shows the signed-in user what they are about to approve:
// the device name, the requesting address and the request window. It answers
// for settled codes too so the page can tell "already used" from "expired".
func DesktopAuthPending(c *gin.Context) {
	setAuthNoStore(c)
	var req dto.DesktopAuthCodeRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	rawCode, ok := validDesktopAuthCode(req.UserCode)
	if !ok {
		writeDesktopAuthInvalid(c)
		return
	}
	now := common.GetTimestamp()
	request, err := model.FindLatestDesktopAuthByUserCode(rawCode)
	if err != nil {
		if errors.Is(err, model.ErrDesktopAuthInvalid) {
			writeDesktopAuthInvalid(c)
			return
		}
		writeDesktopAuthInternalError(c, err)
		return
	}
	common.ApiSuccess(c, dto.DesktopAuthPendingResponse{
		Status:     model.EffectiveDesktopAuthStatus(request, now),
		DeviceName: request.DeviceName,
		Ip:         request.RequestIp,
		CreatedAt:  request.CreatedAt,
		ExpiresAt:  request.ExpiresAt,
	})
}

// ApproveDesktopAuth is the browser-confirmed approval. It requires a browser
// session (PATs are rejected at the route) and a fresh security proof: users
// with two-factor or a passkey verify with it, everyone else confirms with
// their password or linked OAuth account.
func ApproveDesktopAuth(c *gin.Context) {
	setAuthNoStore(c)
	identity, ok := requireBrowserSession(c)
	if !ok {
		return
	}
	var req dto.DesktopAuthCodeRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	rawCode, ok := validDesktopAuthCode(req.UserCode)
	if !ok {
		writeDesktopAuthInvalid(c)
		return
	}
	if middleware.RequireSecurityProof(c, service.VerificationOperation{Scope: service.VerificationScopeDesktopAuthorize}) == nil {
		return
	}
	now := common.GetTimestamp()
	request, err := model.ApproveDesktopAuth(rawCode, identity.UserID, identity.UserAuthVersion, c.ClientIP(), c.Request.UserAgent(), now)
	if err != nil {
		writeDesktopAuthActionError(c, err)
		return
	}
	// The user code is deliberately left out of every audit record.
	recordUserSecurityAudit(c, identity.UserID, "desktop.authorize.approve", map[string]any{
		"device_name": request.DeviceName,
	})
	common.ApiSuccess(c, gin.H{
		"status":      constant.DesktopAuthStatusApproved,
		"device_name": request.DeviceName,
	})
}

// DenyDesktopAuth rejects a pending browser authorization. Denying is always
// safe, so it needs no security proof; the desktop observes the denial on its
// next poll.
func DenyDesktopAuth(c *gin.Context) {
	setAuthNoStore(c)
	identity, ok := requireBrowserSession(c)
	if !ok {
		return
	}
	var req dto.DesktopAuthCodeRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	rawCode, ok := validDesktopAuthCode(req.UserCode)
	if !ok {
		writeDesktopAuthInvalid(c)
		return
	}
	now := common.GetTimestamp()
	if err := model.DenyDesktopAuth(rawCode, identity.UserID, now); err != nil {
		writeDesktopAuthActionError(c, err)
		return
	}
	recordUserSecurityAudit(c, identity.UserID, "desktop.authorize.deny", map[string]any{})
	common.ApiSuccess(c, gin.H{"status": constant.DesktopAuthStatusDenied})
}

func validDesktopAuthCode(input string) (string, bool) {
	normalized := model.NormalizeDesktopUserCode(input)
	if len(normalized) != constant.DesktopAuthUserCodeLength {
		return "", false
	}
	for _, r := range normalized {
		if !strings.ContainsRune(constant.DesktopAuthUserCodeAlphabet, r) {
			return "", false
		}
	}
	return normalized, true
}

func writeDesktopAuthInvalid(c *gin.Context) {
	writeCloudBusinessError(c, http.StatusBadRequest, constant.CloudErrCodeDesktopAuthInvalid, "The desktop authorization code is invalid or expired")
}

func writeDesktopAuthActionError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, model.ErrDesktopAuthInvalid):
		writeCloudBusinessError(c, http.StatusBadRequest, constant.CloudErrCodeDesktopAuthInvalid, "The desktop authorization code is invalid or expired")
	case errors.Is(err, model.ErrDesktopAuthNotPending), errors.Is(err, model.ErrDesktopAuthConsumed), errors.Is(err, model.ErrDesktopAuthNotOwner):
		writeCloudBusinessError(c, http.StatusBadRequest, constant.CloudErrCodeDesktopAuthInvalid, "The desktop authorization request is no longer pending")
	default:
		writeDesktopAuthInternalError(c, err)
	}
}

func writeDesktopAuthInternalError(c *gin.Context, err error) {
	common.SysError(common.LogText("desktop auth request failed: %s", err.Error()))
	common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Internal server error"))
}
