package controller

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"path"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/objectstore"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

type oidcAvatarFixture struct {
	store         service.Avatars
	avatarBaseURL string
	userinfo      map[string]any
}

// setupOIDCAvatarTest wires a fake OIDC issuer and avatar CDN on loopback
// httptest servers. The SSRF fetch policy is relaxed for private addresses
// because both servers listen on 127.0.0.1; URL, size and format validation
// stay active.
func setupOIDCAvatarTest(t *testing.T) *oidcAvatarFixture {
	t.Helper()
	userinfo := map[string]any{
		"sub": "oidc-avatar-user", "email": "avatar@example.com", "name": "Avatar User",
		"preferred_username": "avatar-user",
	}
	fixture := &oidcAvatarFixture{store: service.Avatars{Store: avatarTestStore(t)}, userinfo: userinfo}

	imageServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/avatar.png":
			w.Header().Set("Content-Type", "image/png")
			_, _ = w.Write(avatarPNGForTest(t))
		case "/broken.png":
			_, _ = w.Write([]byte("not an image"))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(imageServer.Close)
	fixture.avatarBaseURL = imageServer.URL

	identityServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/token":
			payload, err := common.Marshal(map[string]any{"access_token": "test-access", "token_type": "Bearer"})
			if assert.NoError(t, err) {
				_, _ = w.Write(payload)
			}
		case "/userinfo":
			payload, err := common.Marshal(fixture.userinfo)
			if assert.NoError(t, err) {
				_, _ = w.Write(payload)
			}
		default:
			t.Errorf("unexpected OIDC endpoint: %s", r.URL.Path)
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(identityServer.Close)

	settings := system_setting.GetOIDCSettings()
	originalOIDC := *settings
	fetch := system_setting.GetFetchSetting()
	originalFetch := *fetch
	service.InitHttpClient()
	settings.Enabled = true
	settings.ClientId = "oidc-avatar-test"
	settings.TokenEndpoint = identityServer.URL + "/token"
	settings.UserInfoEndpoint = identityServer.URL + "/userinfo"
	fetch.EnableSSRFProtection = true
	fetch.AllowPrivateIp = true
	fetch.AllowedPorts = nil
	fetch.IpFilterMode = false
	t.Cleanup(func() {
		*settings = originalOIDC
		*fetch = originalFetch
	})
	return fixture
}

// loginWithOIDC runs one complete authorization round trip and returns the
// login response body.
func loginWithOIDC(t *testing.T, handler OAuthHandler) map[string]any {
	t.Helper()
	flowToken, _, err := model.CreateAuthFlow(model.AuthFlowCreate{
		Purpose: model.AuthFlowPurposeOAuth, Provider: "oidc",
		Intent: model.AuthFlowIntentLogin, Payload: `{}`, ExpiresAt: time.Now().Add(10 * time.Minute),
	})
	require.NoError(t, err)
	response := securityEnrollmentRequest(http.MethodGet,
		"/api/oauth/oidc?state="+flowToken+"&code=test", "", "", service.AuthIdentity{},
		func(c *gin.Context) {
			c.Params = gin.Params{{Key: "provider", Value: "oidc"}}
			handler.Handle(c)
		},
	)
	require.Equal(t, http.StatusOK, response.Code, response.Body.String())
	var body struct {
		Success bool           `json:"success"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(response.Body.Bytes(), &body))
	require.True(t, body.Success, response.Body.String())
	require.NotEmpty(t, body.Data["access_token"])
	return body.Data
}

func TestOAuthLoginInheritsProviderAvatar(t *testing.T) {
	setupSecurityEnrollmentTest(t)
	fixture := setupOIDCAvatarTest(t)
	fixture.userinfo["picture"] = fixture.avatarBaseURL + "/avatar.png"
	handler := OAuthHandler{Avatars: fixture.store}
	users := func() []model.User {
		t.Helper()
		var list []model.User
		require.NoError(t, model.DB.Order("id").Find(&list).Error)
		return list
	}

	loginWithOIDC(t, handler)
	require.Len(t, users(), 2, "registration creates one additional user")
	created := users()[1]
	inherited := created.GetSetting().AvatarUrl
	require.Regexp(t, `^/api/avatar/[a-f0-9]{32}\.png$`, inherited)
	assert.NotContains(t, inherited, fixture.avatarBaseURL, "the external URL is never persisted")
	stored, err := fixture.store.Read(t.Context(), path.Base(inherited))
	require.NoError(t, err)
	assert.NotEmpty(t, stored)

	// A manual upload always wins over the provider avatar on later logins,
	// and the provider avatar is not downloaded again once an avatar exists.
	recorder := &putCountingStore{Store: fixture.store.Store}
	manual := AvatarHandler{Avatars: service.Avatars{Store: recorder}}
	message, uploaded := uploadAvatarForTest(t, manual, created.Id, "manual.png", avatarPNGForTest(t))
	require.Empty(t, message)
	require.NotEqual(t, inherited, uploaded)
	putsAfterUpload := recorder.puts

	loginWithOIDC(t, OAuthHandler{Avatars: fixture.store})
	current, err := model.GetUserById(created.Id, false)
	require.NoError(t, err)
	assert.Equal(t, uploaded, current.GetSetting().AvatarUrl)
	assert.Equal(t, putsAfterUpload, recorder.puts, "no provider avatar is stored while a manual avatar exists")
	_, err = fixture.store.Read(t.Context(), path.Base(inherited))
	assert.ErrorIs(t, err, objectstore.ErrObjectNotFound)
	_, err = fixture.store.Read(t.Context(), path.Base(uploaded))
	assert.NoError(t, err)
}

type putCountingStore struct {
	objectstore.Store
	puts int
}

func (s *putCountingStore) Put(ctx context.Context, key string, body io.Reader, contentType string) error {
	s.puts++
	return s.Store.Put(ctx, key, body, contentType)
}

func TestOAuthBindInheritsProviderAvatar(t *testing.T) {
	user, identity := setupSecurityEnrollmentTest(t)
	fixture := setupOIDCAvatarTest(t)
	fixture.userinfo["picture"] = fixture.avatarBaseURL + "/avatar.png"

	bindWithOIDC(t, OAuthHandler{Avatars: fixture.store}, identity)

	stored, err := model.GetUserById(user.Id, false)
	require.NoError(t, err)
	assert.Equal(t, "oidc-avatar-user", stored.OidcId)
	avatarURL := stored.GetSetting().AvatarUrl
	require.Regexp(t, `^/api/avatar/[a-f0-9]{32}\.png$`, avatarURL)
	_, err = fixture.store.Read(t.Context(), path.Base(avatarURL))
	assert.NoError(t, err)
}

func TestOAuthBindKeepsManualAvatar(t *testing.T) {
	user, identity := setupSecurityEnrollmentTest(t)
	fixture := setupOIDCAvatarTest(t)
	fixture.userinfo["picture"] = fixture.avatarBaseURL + "/avatar.png"
	recorder := &putCountingStore{Store: fixture.store.Store}
	handler := OAuthHandler{Avatars: service.Avatars{Store: recorder}}

	message, uploaded := uploadAvatarForTest(t, AvatarHandler{Avatars: handler.Avatars}, user.Id, "manual.png", avatarPNGForTest(t))
	require.Empty(t, message)
	require.NotEmpty(t, uploaded)
	puts := recorder.puts

	bindWithOIDC(t, handler, identity)

	stored, err := model.GetUserById(user.Id, false)
	require.NoError(t, err)
	assert.Equal(t, uploaded, stored.GetSetting().AvatarUrl)
	assert.Equal(t, puts, recorder.puts, "no provider avatar is stored while a manual avatar exists")
	_, err = fixture.store.Read(t.Context(), path.Base(uploaded))
	assert.NoError(t, err)
}

func bindWithOIDC(t *testing.T, handler OAuthHandler, identity service.AuthIdentity) map[string]any {
	t.Helper()
	operation := service.VerificationOperation{Scope: service.VerificationScopeAccountBind, Context: []byte(`{"provider":"oidc"}`)}
	proof := issueSecurityEnrollmentProof(t, identity, operation, service.VerificationMethodPassword)
	started := securityEnrollmentRequest(http.MethodPost, "/api/oauth/state",
		`{"provider":"oidc","intent":"bind"}`, proof, identity, GenerateOAuthCode)
	var state struct {
		Success bool `json:"success"`
		Data    struct {
			FlowToken string `json:"flow_token"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(started.Body.Bytes(), &state))
	require.True(t, state.Success, started.Body.String())

	response := securityEnrollmentRequest(http.MethodGet,
		"/api/oauth/oidc?state="+state.Data.FlowToken+"&code=test", "", "", identity,
		func(c *gin.Context) {
			c.Params = gin.Params{{Key: "provider", Value: "oidc"}}
			handler.Handle(c)
		},
	)
	require.Equal(t, http.StatusOK, response.Code, response.Body.String())
	var body struct {
		Success bool           `json:"success"`
		Data    map[string]any `json:"data"`
	}
	require.NoError(t, common.Unmarshal(response.Body.Bytes(), &body))
	require.True(t, body.Success, response.Body.String())
	return body.Data
}

func TestOAuthLoginImportFailureStillSignsIn(t *testing.T) {
	for _, tc := range []struct {
		name    string
		picture func(base string) string
	}{
		{"source is not an image", func(base string) string { return base + "/broken.png" }},
		{"source is missing", func(base string) string { return base + "/missing.png" }},
		{"scheme is not http", func(string) string { return "file:///etc/passwd" }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			setupSecurityEnrollmentTest(t)
			fixture := setupOIDCAvatarTest(t)
			fixture.userinfo["picture"] = tc.picture(fixture.avatarBaseURL)
			loginWithOIDC(t, OAuthHandler{Avatars: fixture.store})
			var stored model.User
			require.NoError(t, model.DB.Where("oidc_id = ?", "oidc-avatar-user").First(&stored).Error)
			assert.Empty(t, stored.GetSetting().AvatarUrl)
		})
	}
}

func TestOAuthLoginAvatarRejectsPrivateNetworkSource(t *testing.T) {
	setupSecurityEnrollmentTest(t)
	fixture := setupOIDCAvatarTest(t)
	fixture.userinfo["picture"] = fixture.avatarBaseURL + "/avatar.png"
	// The fixture relaxes the private-address rule because its fake servers run
	// on loopback. Restore the production rule for this case.
	system_setting.GetFetchSetting().AllowPrivateIp = false

	loginWithOIDC(t, OAuthHandler{Avatars: fixture.store})
	var stored model.User
	require.NoError(t, model.DB.Where("oidc_id = ?", "oidc-avatar-user").First(&stored).Error)
	assert.Empty(t, stored.GetSetting().AvatarUrl)
}

func TestOAuthLoginAvatarSurvivesCachePublishFailure(t *testing.T) {
	setupSecurityEnrollmentTest(t)
	fixture := setupOIDCAvatarTest(t)
	fixture.userinfo["picture"] = fixture.avatarBaseURL + "/avatar.png"

	// The setting update reaches the database, then the cache publication
	// fails. The imported object must survive because the setting already
	// references it. Only the one statement writing the setting column errs;
	// earlier user writes for registration and binding must succeed.
	fired := false
	require.NoError(t, model.DB.Callback().Update().After("gorm:commit_or_rollback_transaction").
		Register("oauth-avatar:fail-once", func(tx *gorm.DB) {
			if !fired && strings.Contains(tx.Statement.SQL.String(), "setting") {
				fired = true
				tx.AddError(errors.New("cache unavailable"))
			}
		}))

	loginWithOIDC(t, OAuthHandler{Avatars: fixture.store})
	var stored model.User
	require.NoError(t, model.DB.Where("oidc_id = ?", "oidc-avatar-user").First(&stored).Error)
	avatarURL := stored.GetSetting().AvatarUrl
	require.Regexp(t, `^/api/avatar/[a-f0-9]{32}\.png$`, avatarURL)
	_, err := fixture.store.Read(t.Context(), path.Base(avatarURL))
	assert.NoError(t, err, "a referenced avatar object must never be removed")
}
