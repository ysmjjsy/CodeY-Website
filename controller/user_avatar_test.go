package controller

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"image"
	"image/color"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/objectstore"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// Exercise the actual SDK and key prefixing without requiring a running S3
// service for ordinary tests. Tests with TEST_S3_ENDPOINT also run on SeaweedFS.
func avatarTestStore(t *testing.T) objectstore.Store {
	t.Helper()
	var mu sync.Mutex
	data := map[string][]byte{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		key := r.URL.Path
		assert.Regexp(t, `^/private/tenant/avatars/[a-f0-9]{32}\.png$`, key)
		switch r.Method {
		case http.MethodPut:
			assert.Equal(t, "image/png", r.Header.Get("Content-Type"))
			assert.Equal(t, "*", r.Header.Get("If-None-Match"))
			b, err := io.ReadAll(r.Body)
			assert.NoError(t, err)
			data[key] = b
		case http.MethodDelete:
			delete(data, key)
			w.WriteHeader(http.StatusNoContent)
		case http.MethodGet:
			if b, ok := data[key]; ok {
				_, _ = w.Write(b)
				return
			}
			w.Header().Set("Content-Type", "application/xml")
			w.WriteHeader(http.StatusNotFound)
			_, _ = io.WriteString(w, "<Error><Code>NoSuchKey</Code></Error>")
		default:
			t.Errorf("unexpected S3 operation %s", r.Method)
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	t.Cleanup(server.Close)
	client, err := objectstore.New(objectstore.Config{Endpoint: server.URL, Bucket: "private", Prefix: "tenant", PathStyle: true, Region: "us-east-1", AccessKey: "test", SecretKey: "test"})
	require.NoError(t, err)
	return client.Namespace("avatars")
}

func avatarTestHandler(t *testing.T) AvatarHandler {
	t.Helper()
	return AvatarHandler{Avatars: service.Avatars{Store: avatarTestStore(t)}}
}

func TestUserAvatarUploadStoresAndServesImage(t *testing.T) {
	checkAvatarReplacement(t, avatarTestHandler(t))
}

func TestUserAvatarSeaweedFS(t *testing.T) {
	if os.Getenv("TEST_S3_ENDPOINT") == "" {
		t.Skip("set TEST_S3_ENDPOINT and test credentials to run")
	}
	client, err := objectstore.New(objectstore.Config{
		Endpoint: os.Getenv("TEST_S3_ENDPOINT"), Region: "us-east-1", PathStyle: true,
		Bucket: os.Getenv("TEST_S3_BUCKET"), AccessKey: os.Getenv("TEST_S3_ACCESS_KEY"), SecretKey: os.Getenv("TEST_S3_SECRET_KEY"),
		Prefix: "tests/" + rand.Text(),
	})
	require.NoError(t, err)
	avatars := client.Namespace("avatars")
	checkAvatarReplacement(t, AvatarHandler{Avatars: service.Avatars{Store: avatars}})
	keys, err := avatars.List(t.Context(), "", 10)
	require.NoError(t, err)
	require.Empty(t, keys)
}

func checkAvatarReplacement(t *testing.T, handler AvatarHandler) {
	t.Helper()
	user, _ := setupSecurityEnrollmentTest(t)
	message, firstURL := uploadAvatarForTest(t, handler, user.Id, "first.png", avatarPNGForTest(t))
	require.Empty(t, message)
	require.Regexp(t, `^/api/avatar/[a-f0-9]{32}\.png$`, firstURL)
	defer handler.Avatars.Remove(t.Context(), firstURL)
	first, err := handler.Avatars.Read(t.Context(), path.Base(firstURL))
	require.NoError(t, err)
	require.NotEmpty(t, first)

	stored, err := model.GetUserById(user.Id, false)
	require.NoError(t, err)
	assert.Equal(t, firstURL, stored.GetSetting().AvatarUrl)
	message, secondURL := uploadAvatarForTest(t, handler, user.Id, "second.png", avatarPNGSizeForTest(t, 90, 60))
	require.Empty(t, message)
	defer handler.Avatars.Remove(t.Context(), secondURL)
	require.NotEqual(t, firstURL, secondURL)
	_, err = handler.Avatars.Read(t.Context(), path.Base(firstURL))
	assert.ErrorIs(t, err, objectstore.ErrObjectNotFound)
	// An unrelated URL with a matching basename must never delete an avatar.
	handler.Avatars.Remove(t.Context(), "https://example.com"+secondURL)
	handler.Avatars.Remove(t.Context(), "/api/avatar/../"+path.Base(secondURL))
	router := gin.New()
	router.GET("/api/avatar/:filename", handler.Get)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, secondURL, nil))
	require.Equal(t, http.StatusOK, response.Code)
	assert.Equal(t, "image/png", response.Header().Get("Content-Type"))
	assert.Equal(t, "nosniff", response.Header().Get("X-Content-Type-Options"))
	assert.Contains(t, response.Header().Get("Cache-Control"), "immutable")
	img, err := png.Decode(response.Body)
	require.NoError(t, err)
	assert.Equal(t, image.Rect(0, 0, 512, 512), img.Bounds())
}

// Remember the new object even when the upload response contains no URL.
type recordingAvatarStore struct {
	objectstore.Store
	lastKey string
}

func (s *recordingAvatarStore) Put(ctx context.Context, key string, body io.Reader, contentType string) error {
	s.lastKey = key
	return s.Store.Put(ctx, key, body, contentType)
}

func TestUserAvatarSettingsFailure(t *testing.T) {
	for _, tc := range []struct {
		name       string
		committed  bool
		readFailed bool
	}{
		{name: "before commit"},
		{name: "after commit", committed: true},
		{name: "commit cannot be confirmed", committed: true, readFailed: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			user, _ := setupSecurityEnrollmentTest(t)
			handler := avatarTestHandler(t)
			message, previous := uploadAvatarForTest(t, handler, user.Id, "first.png", avatarPNGForTest(t))
			require.Empty(t, message)
			require.NotEmpty(t, previous)
			store := &recordingAvatarStore{Store: handler.Avatars.Store}
			handler.Avatars.Store = store

			failed := false
			failUpdate := func(tx *gorm.DB) {
				failed = true
				tx.AddError(errors.New("settings update interrupted"))
			}
			updates := model.DB.Callback().Update()
			if tc.committed {
				require.NoError(t, updates.After("gorm:commit_or_rollback_transaction").Register("avatar:after", failUpdate))
			} else {
				require.NoError(t, updates.Before("gorm:update").Register("avatar:before", failUpdate))
			}
			if tc.readFailed {
				require.NoError(t, model.DB.Callback().Query().Before("gorm:query").Register("avatar:read", func(tx *gorm.DB) {
					if failed {
						tx.AddError(errors.New("read unavailable"))
						failed = false
					}
				}))
			}

			message, updated := uploadAvatarForTest(t, handler, user.Id, "second.png", avatarPNGForTest(t))
			require.NotEmpty(t, store.lastKey)
			stored, err := model.GetUserById(user.Id, false)
			require.NoError(t, err)
			newURL := "/api/avatar/" + store.lastKey
			if tc.committed && !tc.readFailed {
				assert.Empty(t, message)
				assert.Equal(t, newURL, updated)
			} else {
				assert.Equal(t, "Update failed", message)
				assert.Empty(t, updated)
			}
			_, newErr := handler.Avatars.Read(t.Context(), store.lastKey)
			_, oldErr := handler.Avatars.Read(t.Context(), path.Base(previous))
			if !tc.committed {
				assert.Equal(t, previous, stored.GetSetting().AvatarUrl)
				assert.ErrorIs(t, newErr, objectstore.ErrObjectNotFound)
				assert.NoError(t, oldErr)
				return
			}
			assert.Equal(t, newURL, stored.GetSetting().AvatarUrl)
			assert.NoError(t, newErr)
			if tc.readFailed {
				assert.NoError(t, oldErr)
			} else {
				assert.ErrorIs(t, oldErr, objectstore.ErrObjectNotFound)
			}
		})
	}
}

func TestUserAvatarUploadRejectsUnsupportedAndOversizedFiles(t *testing.T) {
	user, _ := setupSecurityEnrollmentTest(t)
	handler := avatarTestHandler(t)

	invalidMessage, invalidURL := uploadAvatarForTest(t, handler, user.Id, "note.txt", []byte("not an image"))
	assert.Equal(t, "Unsupported image format", invalidMessage)
	assert.Empty(t, invalidURL)

	oversizedMessage, oversizedURL := uploadAvatarForTest(t, handler, user.Id, "huge.png", bytes.Repeat([]byte{0}, int(service.AvatarUploadLimit)+1))
	assert.Equal(t, "Image is too large", oversizedMessage)
	assert.Empty(t, oversizedURL)

	// A small file can still describe a decompression bomb; the service
	// rejects it by declared dimensions before decoding every pixel.
	wideMessage, wideURL := uploadAvatarForTest(t, handler, user.Id, "wide.png", avatarPNGSizeForTest(t, 4097, 1))
	assert.Equal(t, "Image is too large", wideMessage)
	assert.Empty(t, wideURL)

	stored, err := model.GetUserById(user.Id, false)
	require.NoError(t, err)
	assert.Empty(t, stored.GetSetting().AvatarUrl)
}

func TestUserAvatarRouteRejectsNamesOutsideServerTokens(t *testing.T) {
	handler := AvatarHandler{}
	router := gin.New()
	router.GET("/api/avatar/:filename", handler.Get)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/avatar/../../etc/passwd", nil))

	assert.Equal(t, http.StatusNotFound, response.Code)
}

func TestUserAvatarRouteDoesNotCacheMissingFiles(t *testing.T) {
	handler := avatarTestHandler(t)
	router := gin.New()
	router.GET("/api/avatar/:filename", handler.Get)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/avatar/0123456789abcdef0123456789abcdef.png", nil))

	assert.Equal(t, http.StatusNotFound, response.Code)
	assert.Empty(t, response.Header().Get("Cache-Control"))
}

func TestUserAvatarUnavailable(t *testing.T) {
	user, _ := setupSecurityEnrollmentTest(t)
	handler := avatarTestHandler(t)
	_, current := uploadAvatarForTest(t, handler, user.Id, "current.png", avatarPNGForTest(t))
	require.NotEmpty(t, current)
	offline := AvatarHandler{}
	message, updated := uploadAvatarForTest(t, offline, user.Id, "update.png", avatarPNGForTest(t))
	assert.Equal(t, "Failed to upload avatar", message)
	assert.Empty(t, updated)
	stored, err := model.GetUserById(user.Id, false)
	require.NoError(t, err)
	assert.Equal(t, current, stored.GetSetting().AvatarUrl)
	router := gin.New()
	router.GET("/api/avatar/:filename", offline.Get)
	res := httptest.NewRecorder()
	router.ServeHTTP(res, httptest.NewRequest(http.MethodGet, current, nil))
	assert.Equal(t, http.StatusServiceUnavailable, res.Code)
	assert.Equal(t, "no-store", res.Header().Get("Cache-Control"))
}

func uploadAvatarForTest(t *testing.T, handler AvatarHandler, userID int, filename string, content []byte) (string, string) {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("avatar", filename)
	require.NoError(t, err)
	_, err = part.Write(content)
	require.NoError(t, err)
	require.NoError(t, writer.Close())

	response := httptest.NewRecorder()
	context, _ := gin.CreateTestContext(response)
	context.Request = httptest.NewRequest(http.MethodPost, "/api/user/avatar", &body)
	context.Request.Header.Set("Content-Type", writer.FormDataContentType())
	context.Set("id", userID)
	context.Set("role", common.RoleCommonUser)
	handler.Update(context)

	var result struct {
		Message string `json:"message"`
		Data    struct {
			AvatarURL string `json:"avatar_url"`
		} `json:"data"`
	}
	require.NoError(t, common.Unmarshal(response.Body.Bytes(), &result))
	return result.Message, result.Data.AvatarURL
}

func avatarPNGForTest(t *testing.T) []byte {
	t.Helper()
	return avatarPNGSizeForTest(t, 64, 64)
}

func avatarPNGSizeForTest(t *testing.T, width, height int) []byte {
	t.Helper()
	imageData := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := range height {
		for x := range width {
			imageData.Set(x, y, color.RGBA{R: uint8(x * 4), G: uint8(y * 4), B: 128, A: 255})
		}
	}
	var buffer bytes.Buffer
	require.NoError(t, png.Encode(&buffer, imageData))
	return buffer.Bytes()
}
