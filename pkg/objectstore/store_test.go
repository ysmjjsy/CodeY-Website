package objectstore_test

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/pkg/objectstore"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNamespaceIsolation(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "/private", r.URL.Path)
		assert.Equal(t, "tenant/market/media/", r.URL.Query().Get("prefix"))
		w.Header().Set("Content-Type", "application/xml")
		_, _ = fmt.Fprint(w, `<ListBucketResult><Contents><Key>tenant/market/media/logo</Key></Contents></ListBucketResult>`)
	}))
	t.Cleanup(server.Close)
	cfg := objectstore.Config{
		Endpoint: server.URL, PresignEndpoint: "https://download.example.org",
		Bucket: "private", Region: "us-east-1", Prefix: "tenant", PathStyle: true,
		AccessKey: "test", SecretKey: "test",
	}
	client, err := objectstore.New(cfg)
	require.NoError(t, err)
	market := client.Namespace("market")
	keys, err := market.List(t.Context(), "media/", 10)
	require.NoError(t, err)
	require.Equal(t, []string{"media/logo"}, keys)
	for _, name := range []string{"market", "avatars"} {
		store := client.Namespace(name)
		signed, err := store.PresignGet(t.Context(), keys[0], time.Minute)
		require.NoError(t, err)
		u, err := url.Parse(signed)
		require.NoError(t, err)
		assert.Equal(t, "download.example.org", u.Host)
		assert.Equal(t, "/private/tenant/"+name+"/media/logo", u.Path)
		assert.Equal(t, "60", u.Query().Get("X-Amz-Expires"))
	}
	for _, key := range []string{"../avatars/file", "/absolute", "x/./y", `a\b`, "x//y"} {
		assert.ErrorIs(t, market.Put(t.Context(), key, strings.NewReader(""), ""), objectstore.ErrInvalidKey)
		_, err = market.Get(t.Context(), key)
		assert.ErrorIs(t, err, objectstore.ErrInvalidKey)
		_, err = market.Head(t.Context(), key)
		assert.ErrorIs(t, err, objectstore.ErrInvalidKey)
		assert.ErrorIs(t, market.Delete(t.Context(), key), objectstore.ErrInvalidKey)
		_, err = market.PresignGet(t.Context(), key, time.Minute)
		assert.ErrorIs(t, err, objectstore.ErrInvalidKey)
		_, err = market.List(t.Context(), key, 1)
		assert.ErrorIs(t, err, objectstore.ErrInvalidKey)
	}
}

func TestS3Configuration(t *testing.T) {
	t.Setenv("S3_ENDPOINT", "https://storage.example.org")
	t.Setenv("S3_BUCKET", "private")
	t.Setenv("S3_REGION", "us-east-1")
	t.Setenv("S3_ACCESS_KEY", "test")
	t.Setenv("S3_SECRET_KEY", "test")
	t.Setenv("S3_PREFIX", "")
	t.Setenv("S3_PRESIGN_ENDPOINT", "")
	client, err := objectstore.New(objectstore.LoadConfigFromEnv())
	require.NoError(t, err)
	avatars := client.Namespace("avatars")
	require.NotNil(t, avatars)
	assert.False(t, avatars.CanPresign())
	_, err = avatars.PresignGet(t.Context(), "image.png", time.Minute)
	assert.ErrorIs(t, err, objectstore.ErrUnavailable)
	for key, value := range map[string]string{
		"S3_ENDPOINT": "https://user:password@example.org", "S3_PRESIGN_ENDPOINT": "https://example.org?token=abc",
		"S3_BUCKET": "", "S3_SECRET_KEY": "", "S3_PREFIX": "tenant/../other",
	} {
		t.Run(key, func(t *testing.T) {
			t.Setenv(key, value)
			unconfigured, err := objectstore.New(objectstore.LoadConfigFromEnv())
			require.Error(t, err)
			assert.Nil(t, unconfigured.Namespace("avatars"))
		})
	}
}
