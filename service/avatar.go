package service

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	"image/png"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/pkg/objectstore"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

const (
	// AvatarUploadLimit bounds the bytes accepted for one avatar upload.
	AvatarUploadLimit     int64 = 5 << 20
	avatarOutputSize            = 512
	avatarMaxSourceEdge         = 4096
	avatarMaxSourcePixels       = 16_000_000
	avatarURLPrefix             = "/api/avatar/"
	avatarStoreTimeout          = 10 * time.Second
)

var (
	ErrAvatarTooLarge     = errors.New("avatar image is too large")
	ErrAvatarUnsupported  = errors.New("avatar image format is not supported")
	avatarFileNamePattern = regexp.MustCompile(`^[a-f0-9]{32}\.png$`)
)

// Avatars receives only the private avatar namespace at startup.
type Avatars struct{ Store objectstore.Store }

// Save normalizes the image before uploading. A new key on each replacement
// keeps the public URL immutable and independent of S3 credentials.
func (a Avatars) Save(ctx context.Context, source io.Reader) (string, error) {
	if a.Store == nil {
		return "", objectstore.ErrUnavailable
	}
	data, err := io.ReadAll(io.LimitReader(source, AvatarUploadLimit+1))
	if err != nil {
		return "", err
	}
	if int64(len(data)) > AvatarUploadLimit {
		return "", ErrAvatarTooLarge
	}

	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil {
		return "", ErrAvatarUnsupported
	}
	switch format {
	case "png", "jpeg", "webp", "gif":
	default:
		return "", ErrAvatarUnsupported
	}
	if config.Width <= 0 || config.Height <= 0 ||
		config.Width > avatarMaxSourceEdge || config.Height > avatarMaxSourceEdge ||
		int64(config.Width)*int64(config.Height) > avatarMaxSourcePixels {
		return "", ErrAvatarTooLarge
	}

	decoded, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return "", ErrAvatarUnsupported
	}

	var encoded bytes.Buffer
	if err := png.Encode(&encoded, squareAvatar(decoded)); err != nil {
		return "", err
	}

	token := make([]byte, 16)
	if _, err := rand.Read(token); err != nil {
		return "", err
	}
	name := hex.EncodeToString(token) + ".png"
	ctx, cancel := context.WithTimeout(ctx, avatarStoreTimeout)
	defer cancel()
	if err := a.Store.Put(ctx, name, bytes.NewReader(encoded.Bytes()), "image/png"); err != nil {
		return "", err
	}
	return avatarURLPrefix + name, nil
}

// ImportFromURL downloads a provider-reported avatar through the SSRF-protected
// client and stores a normalized copy. The remote URL is never persisted, and
// the same size and format validation as user uploads applies.
func (a Avatars) ImportFromURL(ctx context.Context, sourceURL string) (string, error) {
	if err := ValidateSSRFProtectedFetchURL(sourceURL); err != nil {
		return "", err
	}
	if a.Store == nil {
		return "", objectstore.ErrUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, avatarStoreTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, sourceURL, nil)
	if err != nil {
		return "", err
	}
	client := GetSSRFProtectedHTTPClient()
	if client == nil {
		return "", errors.New("HTTP client is not initialized")
	}
	res, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return "", errors.New("avatar source responded with status " + res.Status)
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, AvatarUploadLimit+1))
	if err != nil {
		return "", err
	}
	return a.Save(ctx, bytes.NewReader(body))
}

// Read finishes the bounded download before the handler commits a year-long
// cache header, so a failed transfer cannot cache a truncated image.
func (a Avatars) Read(ctx context.Context, name string) ([]byte, error) {
	if !avatarFileNamePattern.MatchString(name) {
		return nil, objectstore.ErrObjectNotFound
	}
	if a.Store == nil {
		return nil, objectstore.ErrUnavailable
	}
	ctx, cancel := context.WithTimeout(ctx, avatarStoreTimeout)
	defer cancel()
	body, err := a.Store.Get(ctx, name)
	if err != nil {
		return nil, err
	}
	defer body.Close()
	data, err := io.ReadAll(io.LimitReader(body, AvatarUploadLimit+1))
	if err != nil {
		return nil, err
	}
	if len(data) == 0 || int64(len(data)) > AvatarUploadLimit {
		return nil, errors.New("invalid stored avatar size")
	}
	return data, nil
}

// Remove is best-effort after a replacement or a failed settings update.
// Only exact URLs issued by Save are eligible for deletion.
func (a Avatars) Remove(ctx context.Context, avatarURL string) {
	name, ok := strings.CutPrefix(avatarURL, avatarURLPrefix)
	if !ok || !avatarFileNamePattern.MatchString(name) || a.Store == nil {
		return
	}
	cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	if err := a.Store.Delete(cleanup, name); err != nil && !errors.Is(err, objectstore.ErrObjectNotFound) {
		common.SysError(common.LogText("failed to remove avatar: %s", err.Error()))
	}
}

func squareAvatar(source image.Image) image.Image {
	bounds := source.Bounds()
	side := min(bounds.Dx(), bounds.Dy())
	offsetX := bounds.Min.X + (bounds.Dx()-side)/2
	offsetY := bounds.Min.Y + (bounds.Dy()-side)/2
	sourceRect := image.Rect(offsetX, offsetY, offsetX+side, offsetY+side)

	target := image.NewRGBA(image.Rect(0, 0, avatarOutputSize, avatarOutputSize))
	draw.CatmullRom.Scale(target, target.Bounds(), source, sourceRect, draw.Src, nil)
	return target
}
