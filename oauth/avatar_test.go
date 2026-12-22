package oauth

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/system_setting"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func userInfoServer(t *testing.T, body map[string]any) *httptest.Server {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		payload, err := common.Marshal(body)
		if assert.NoError(t, err) {
			_, _ = w.Write(payload)
		}
	}))
	t.Cleanup(server.Close)
	return server
}

func TestDiscordAvatarURL(t *testing.T) {
	assert.Empty(t, discordAvatarURL("42", ""))
	assert.Equal(t,
		"https://cdn.discordapp.com/avatars/42/abc.png",
		discordAvatarURL("42", "abc"),
	)
	// Animated avatar hashes carry the a_ prefix and must keep the gif format.
	assert.Equal(t,
		"https://cdn.discordapp.com/avatars/42/a_abc.gif",
		discordAvatarURL("42", "a_abc"),
	)
}

func TestLinuxDoAvatarURL(t *testing.T) {
	assert.Empty(t, linuxdoAvatarURL(""))
	assert.Equal(t,
		"https://cdn.example/avatars/{id}/512.png",
		linuxdoAvatarURL("https://cdn.example/avatars/{id}/{size}.png"),
	)
	// Discourse user avatars are served by the site, not the connect subdomain.
	assert.Equal(t,
		"https://linux.do/user_avatar/linux.do/user/512/42_2.png",
		linuxdoAvatarURL("/user_avatar/linux.do/user/{size}/42_2.png"),
	)
}

func TestOIDCUserInfoCarriesPicture(t *testing.T) {
	server := userInfoServer(t, map[string]any{
		"sub": "oidc-user", "email": "user@example.com", "name": "OIDC User",
		"preferred_username": "oidc-user", "picture": "https://cdn.example/avatar.png",
	})
	settings := system_setting.GetOIDCSettings()
	original := *settings
	settings.Enabled = true
	settings.UserInfoEndpoint = server.URL
	t.Cleanup(func() { *settings = original })

	user, err := (&OIDCProvider{}).GetUserInfo(t.Context(), &OAuthToken{AccessToken: "token"})
	require.NoError(t, err)
	assert.Equal(t, "https://cdn.example/avatar.png", user.AvatarURL)
}

func TestGenericProviderAvatarCascade(t *testing.T) {
	cases := []struct {
		name string
		body map[string]any
		want string
	}{
		{"oidc picture", map[string]any{"picture": "https://cdn.example/picture.png"}, "https://cdn.example/picture.png"},
		{"github style", map[string]any{"avatar_url": "https://cdn.example/avatar_url.png"}, "https://cdn.example/avatar_url.png"},
		{"plain avatar", map[string]any{"avatar": "https://cdn.example/avatar.png"}, "https://cdn.example/avatar.png"},
		{"missing", map[string]any{}, ""},
		{"picture wins", map[string]any{"picture": "https://cdn.example/first.png", "avatar_url": "https://cdn.example/second.png"}, "https://cdn.example/first.png"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			body := map[string]any{"sub": "generic-user"}
			for key, value := range tc.body {
				body[key] = value
			}
			server := userInfoServer(t, body)
			provider := NewGenericOAuthProvider(&model.CustomOAuthProvider{
				Name: fmt.Sprintf("generic-%s", tc.name), Slug: fmt.Sprintf("generic-%s", tc.name),
				UserInfoEndpoint: server.URL,
				UserIdField:      "sub",
			})
			user, err := provider.GetUserInfo(t.Context(), &OAuthToken{AccessToken: "token", TokenType: "Bearer"})
			require.NoError(t, err)
			assert.Equal(t, tc.want, user.AvatarURL)
		})
	}
}
