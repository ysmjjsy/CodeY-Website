package codey_market

import (
	"bytes"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"io"

	_ "golang.org/x/image/webp"
)

// Media pipeline for marketplace images (icons, screenshots). Uploads are
// decoded, bounded, and re-encoded from the decoded pixels, so a crafted
// file can never pass through with a polyglot payload, trailing data, or a
// spoofed content type. Output is always PNG or JPEG; WebP is accepted on
// input through the x/image decoder.

var ErrImageRejected = errors.New("image rejected")

const (
	maxImageDimension = 4096
	maxImagePixels    = 16 * 1024 * 1024
)

// ProcessImage decodes raw, enforces pixel and dimension caps, and returns
// re-encoded bytes together with the MIME type to store and serve.
func ProcessImage(raw []byte) ([]byte, string, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil {
		return nil, "", ErrImageRejected
	}
	if cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width > maxImageDimension || cfg.Height > maxImageDimension {
		return nil, "", ErrImageRejected
	}
	if int64(cfg.Width)*int64(cfg.Height) > maxImagePixels {
		return nil, "", ErrImageRejected
	}
	decoded, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return nil, "", ErrImageRejected
	}
	var out bytes.Buffer
	if hasAlpha(decoded) {
		if err := png.Encode(&out, decoded); err != nil {
			return nil, "", ErrImageRejected
		}
		return out.Bytes(), "image/png", nil
	}
	if err := jpeg.Encode(&out, decoded, &jpeg.Options{Quality: 90}); err != nil {
		return nil, "", ErrImageRejected
	}
	return out.Bytes(), "image/jpeg", nil
}

func hasAlpha(img image.Image) bool {
	bounds := img.Bounds()
	for y := bounds.Min.Y; y < bounds.Max.Y; y++ {
		for x := bounds.Min.X; x < bounds.Max.X; x++ {
			_, _, _, a := img.At(x, y).RGBA()
			if a != 0xffff {
				return true
			}
		}
	}
	return false
}

// readBounded reads at most limit bytes and fails when more remain, so a
// body can never be fully buffered before its size is known to be legal.
func readBounded(r io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(r, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > limit {
		return nil, errors.New("body exceeds limit")
	}
	return data, nil
}
