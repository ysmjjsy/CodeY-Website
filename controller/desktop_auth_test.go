package controller

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func callDesktopAuthPublic(t *testing.T, handler gin.HandlerFunc, body string) *httptest.ResponseRecorder {
	t.Helper()
	gin.SetMode(gin.TestMode)
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/api/desktop/auth", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", "application/json")
	c.Request.RemoteAddr = "203.0.113.5:4000"
	c.Request.Header.Set("User-Agent", "CodeY Desktop Test/1.0")
	handler(c)
	return recorder
}

func decodeDesktopAuthPayload(t *testing.T, recorder *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var payload map[string]any
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload), recorder.Body.String())
	return payload
}

func startDesktopAuthForTest(t *testing.T) (userCode, pollToken string) {
	t.Helper()
	recorder := callDesktopAuthPublic(t, StartDesktopAuth, `{"installation_id":"install-test","device_name":"Alice's MacBook"}`)
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())
	payload := decodeDesktopAuthPayload(t, recorder)
	require.Equal(t, true, payload["success"])
	data := payload["data"].(map[string]any)
	userCode = data["user_code"].(string)
	pollToken = data["poll_token"].(string)
	assert.Contains(t, data["verify_url"], "/desktop/authorize?code="+url.QueryEscape(userCode))
	assert.Equal(t, float64(600), data["expires_in"])
	assert.Equal(t, float64(2), data["interval"])
	assert.Equal(t, "no-store", recorder.Header().Get("Cache-Control"))
	return userCode, pollToken
}

func pollDesktopAuthRecorder(t *testing.T, pollToken string) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	recorder := callDesktopAuthPublic(t, PollDesktopAuth, fmt.Sprintf(`{"poll_token":%q}`, pollToken))
	require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())
	payload := decodeDesktopAuthPayload(t, recorder)
	require.Equal(t, true, payload["success"])
	return recorder, payload["data"].(map[string]any)
}

func pollDesktopAuthForTest(t *testing.T, pollToken string) map[string]any {
	t.Helper()
	_, data := pollDesktopAuthRecorder(t, pollToken)
	return data
}

func TestDesktopAuthApproveRequiresProofAndIssuesSessionOnPoll(t *testing.T) {
	user, identity := setupSecurityEnrollmentTest(t)
	require.NoError(t, model.DB.AutoMigrate(&model.DesktopAuthRequest{}))

	userCode, pollToken := startDesktopAuthForTest(t)
	rawCode := strings.ReplaceAll(userCode, "-", "")
	codeBody := fmt.Sprintf(`{"user_code":%q}`, userCode)
	assert.Equal(t, constant.DesktopAuthStatusPending, pollDesktopAuthForTest(t, pollToken)["status"])

	pendingRecorder := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/pending", codeBody, "", identity, DesktopAuthPending)
	require.Equal(t, http.StatusOK, pendingRecorder.Code, pendingRecorder.Body.String())
	pending := decodeDesktopAuthPayload(t, pendingRecorder)["data"].(map[string]any)
	assert.Equal(t, constant.DesktopAuthStatusPending, pending["status"])
	assert.Equal(t, "Alice's MacBook", pending["device_name"])
	assert.Equal(t, "203.0.113.5", pending["ip"], "the authorize page shows where the request came from")
	assert.NotZero(t, pending["created_at"])
	assert.NotZero(t, pending["expires_at"])

	// Approval without a fresh verification proof is refused.
	noProof := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/approve", codeBody, "", identity, ApproveDesktopAuth)
	assert.Equal(t, http.StatusForbidden, noProof.Code)
	assert.Equal(t, "SECURITY_PROOF_REQUIRED", decodeDesktopAuthPayload(t, noProof)["code"])
	assert.Equal(t, constant.DesktopAuthStatusPending, pollDesktopAuthForTest(t, pollToken)["status"], "a refused approval leaves the request pending")

	// A proof issued for a different action cannot approve a desktop sign-in.
	wrongScope := issueSecurityEnrollmentProof(t, identity, service.VerificationOperation{Scope: service.VerificationScopePasswordChange}, "password")
	wrongRecorder := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/approve", codeBody, wrongScope, identity, ApproveDesktopAuth)
	assert.Equal(t, http.StatusForbidden, wrongRecorder.Code)
	assert.Equal(t, "SECURITY_PROOF_SCOPE_MISMATCH", decodeDesktopAuthPayload(t, wrongRecorder)["code"])

	proof := issueSecurityEnrollmentProof(t, identity, service.VerificationOperation{Scope: service.VerificationScopeDesktopAuthorize}, "password")
	approvedRecorder := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/approve", codeBody, proof, identity, ApproveDesktopAuth)
	require.Equal(t, http.StatusOK, approvedRecorder.Code, approvedRecorder.Body.String())
	approved := decodeDesktopAuthPayload(t, approvedRecorder)["data"].(map[string]any)
	assert.Equal(t, "approved", approved["status"])
	assert.Equal(t, "Alice's MacBook", approved["device_name"])

	var audits []model.AuditLog
	require.NoError(t, model.LOG_DB.Where("action = ?", "desktop.authorize.approve").Find(&audits).Error)
	require.Len(t, audits, 1)
	assert.Equal(t, user.Id, audits[0].UserId)
	encodedAudit, err := common.Marshal(audits[0])
	require.NoError(t, err)
	assert.Contains(t, string(encodedAudit), "Alice's MacBook")
	assert.NotContains(t, string(encodedAudit), userCode, "the audit trail must not contain the user code")
	assert.NotContains(t, string(encodedAudit), rawCode, "the audit trail must not contain the user code")
	assert.NotContains(t, string(encodedAudit), pollToken, "the audit trail must not contain the poll token")

	var sessionsBefore int64
	require.NoError(t, model.DB.Model(&model.UserSession{}).Where("user_id = ?", user.Id).Count(&sessionsBefore).Error)

	claimRecorder, claimed := pollDesktopAuthRecorder(t, pollToken)
	assert.Equal(t, "approved", claimed["status"])
	accessToken, _ := claimed["access_token"].(string)
	require.NotEmpty(t, accessToken)
	assert.Equal(t, "Bearer", claimed["token_type"])
	assert.NotZero(t, claimed["access_expires_at"])
	assert.Equal(t, "desktop_authorize", claimed["session"].(map[string]any)["login_method"])
	assert.Equal(t, float64(user.Id), claimed["user"].(map[string]any)["id"])
	var refreshCookie *http.Cookie
	for _, cookie := range claimRecorder.Result().Cookies() {
		if cookie.Name == service.RefreshCookieName {
			refreshCookie = cookie
		}
	}
	require.NotNil(t, refreshCookie, "the poll sets the refresh cookie like a password login")
	assert.NotEmpty(t, refreshCookie.Value)
	assert.True(t, refreshCookie.HttpOnly)

	parsed, err := service.ParseAccessToken(accessToken)
	require.NoError(t, err)
	assert.Equal(t, user.Id, parsed.UserID)

	var sessionsAfter int64
	require.NoError(t, model.DB.Model(&model.UserSession{}).Where("user_id = ?", user.Id).Count(&sessionsAfter).Error)
	assert.Equal(t, sessionsBefore+1, sessionsAfter)

	replay := pollDesktopAuthForTest(t, pollToken)
	assert.Equal(t, "expired", replay["status"], "a consumed authorization cannot be claimed again")
	_, hasAccessToken := replay["access_token"]
	assert.False(t, hasAccessToken)
	var sessionsAfterReplay int64
	require.NoError(t, model.DB.Model(&model.UserSession{}).Where("user_id = ?", user.Id).Count(&sessionsAfterReplay).Error)
	assert.Equal(t, sessionsAfter, sessionsAfterReplay, "a replayed poll issues no new session")

	consumedRecorder := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/pending", codeBody, "", identity, DesktopAuthPending)
	require.Equal(t, http.StatusOK, consumedRecorder.Code)
	assert.Equal(t, "consumed", decodeDesktopAuthPayload(t, consumedRecorder)["data"].(map[string]any)["status"])
}

func TestDesktopAuthDenyExpiryAndValidation(t *testing.T) {
	_, identity := setupSecurityEnrollmentTest(t)
	require.NoError(t, model.DB.AutoMigrate(&model.DesktopAuthRequest{}))

	t.Run("deny", func(t *testing.T) {
		userCode, pollToken := startDesktopAuthForTest(t)
		codeBody := fmt.Sprintf(`{"user_code":%q}`, userCode)
		deniedRecorder := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/deny", codeBody, "", identity, DenyDesktopAuth)
		require.Equal(t, http.StatusOK, deniedRecorder.Code, deniedRecorder.Body.String())
		assert.Equal(t, "denied", decodeDesktopAuthPayload(t, deniedRecorder)["data"].(map[string]any)["status"])
		assert.Equal(t, "denied", pollDesktopAuthForTest(t, pollToken)["status"])

		var audits []model.AuditLog
		require.NoError(t, model.LOG_DB.Where("action = ?", "desktop.authorize.deny").Find(&audits).Error)
		require.Len(t, audits, 1)
		encodedAudit, err := common.Marshal(audits[0])
		require.NoError(t, err)
		assert.NotContains(t, string(encodedAudit), userCode)

		proof := issueSecurityEnrollmentProof(t, identity, service.VerificationOperation{Scope: service.VerificationScopeDesktopAuthorize}, "password")
		approveAfterDeny := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/approve", codeBody, proof, identity, ApproveDesktopAuth)
		assert.Equal(t, http.StatusBadRequest, approveAfterDeny.Code)
		assert.Equal(t, "CLOUD_DESKTOP_AUTH_INVALID", decodeDesktopAuthPayload(t, approveAfterDeny)["code"])
	})

	t.Run("expired", func(t *testing.T) {
		now := common.GetTimestamp()
		_, userCode, pollToken, err := model.CreateDesktopAuthRequest("install-expired", "Old Book", "203.0.113.20", now-700)
		require.NoError(t, err)
		assert.Equal(t, "expired", pollDesktopAuthForTest(t, pollToken)["status"])

		codeBody := fmt.Sprintf(`{"user_code":%q}`, userCode)
		pendingRecorder := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/pending", codeBody, "", identity, DesktopAuthPending)
		require.Equal(t, http.StatusOK, pendingRecorder.Code)
		assert.Equal(t, "expired", decodeDesktopAuthPayload(t, pendingRecorder)["data"].(map[string]any)["status"])

		proof := issueSecurityEnrollmentProof(t, identity, service.VerificationOperation{Scope: service.VerificationScopeDesktopAuthorize}, "password")
		approve := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/approve", codeBody, proof, identity, ApproveDesktopAuth)
		assert.Equal(t, http.StatusBadRequest, approve.Code)
		assert.Equal(t, "CLOUD_DESKTOP_AUTH_INVALID", decodeDesktopAuthPayload(t, approve)["code"])
	})

	t.Run("invalid_codes_and_tokens", func(t *testing.T) {
		unknownPending := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/pending", `{"user_code":"ZZZZ-ZZZZ"}`, "", identity, DesktopAuthPending)
		assert.Equal(t, http.StatusBadRequest, unknownPending.Code)
		assert.Equal(t, "CLOUD_DESKTOP_AUTH_INVALID", decodeDesktopAuthPayload(t, unknownPending)["code"])

		malformed := securityEnrollmentRequest(http.MethodPost, "/api/desktop/auth/approve", `{"user_code":"abc"}`, "", identity, ApproveDesktopAuth)
		assert.Equal(t, http.StatusBadRequest, malformed.Code)

		unknownPoll := callDesktopAuthPublic(t, PollDesktopAuth, `{"poll_token":"unknown-token"}`)
		assert.Equal(t, http.StatusBadRequest, unknownPoll.Code)
		assert.Equal(t, "CLOUD_DESKTOP_AUTH_INVALID", decodeDesktopAuthPayload(t, unknownPoll)["code"])

		missingInstallation := callDesktopAuthPublic(t, StartDesktopAuth, `{"installation_id":"","device_name":"Book"}`)
		assert.Equal(t, http.StatusBadRequest, missingInstallation.Code)

		longName := callDesktopAuthPublic(t, StartDesktopAuth, fmt.Sprintf(`{"installation_id":"install-x","device_name":%q}`, strings.Repeat("桌", 65)))
		assert.Equal(t, http.StatusBadRequest, longName.Code, "device names longer than 64 runes are refused")
	})
}

func TestDesktopAuthApproveRejectsPersonalAccessToken(t *testing.T) {
	user, _ := setupAccessTokenAudit(t)
	require.NoError(t, model.DB.AutoMigrate(&model.DesktopAuthRequest{}))
	pat, _ := createScopedAccessToken(t, user.Id, 0, "cloud_computer:write")

	_, userCode, pollToken, err := model.CreateDesktopAuthRequest("install-pat", "PAT Book", "203.0.113.30", common.GetTimestamp())
	require.NoError(t, err)

	router := gin.New()
	router.Use(middleware.RequestId(), middleware.AccessTokenAudit())
	api := router.Group("/api")
	api.POST("/desktop/auth/pending", middleware.UserAuth(), DesktopAuthPending)
	api.POST("/desktop/auth/approve", middleware.UserAuth(), ApproveDesktopAuth)
	api.POST("/desktop/auth/deny", middleware.UserAuth(), DenyDesktopAuth)

	body := fmt.Sprintf(`{"user_code":%q}`, userCode)
	for _, path := range []string{"/api/desktop/auth/pending", "/api/desktop/auth/approve", "/api/desktop/auth/deny"} {
		t.Run(path, func(t *testing.T) {
			recorder := accessTokenRequest(router, http.MethodPost, path, pat, "", body)
			assert.Equal(t, http.StatusForbidden, recorder.Code, recorder.Body.String())
			assert.Equal(t, "AUTH_SESSION_REQUIRED", decodeDesktopAuthPayload(t, recorder)["code"],
				"a personal access token can never approve, deny or inspect a desktop sign-in")
		})
	}

	request, err := model.FindDesktopAuthByPollToken(pollToken)
	require.NoError(t, err)
	assert.Equal(t, "pending", request.Status, "the refused PAT calls leave the authorization pending")
	assert.Zero(t, request.UserId)
}
