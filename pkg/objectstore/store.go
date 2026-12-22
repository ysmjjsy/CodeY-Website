// Package objectstore shares one S3 connection configuration across the gateway.
// Each business service works exclusively with keys relative to its namespace.
package objectstore

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/url"
	"strings"
	"time"
	"unicode"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/aws/smithy-go"
)

// Store never overwrites an existing object. Get transfers ownership of the
// response body to the caller. List returns keys suitable for use with Get.
type Store interface {
	Put(ctx context.Context, key string, body io.Reader, contentType string) error
	Get(ctx context.Context, key string) (io.ReadCloser, error)
	Head(ctx context.Context, key string) (ObjectMeta, error)
	Delete(ctx context.Context, key string) error
	CanPresign() bool
	// PresignGet signs against the externally reachable endpoint. The internal
	// endpoint URL must never be rewritten after signing, because the host is
	// part of the signature.
	PresignGet(ctx context.Context, key string, ttl time.Duration) (string, error)
	List(ctx context.Context, prefix string, maxKeys int) ([]string, error)
}

type ObjectMeta struct {
	SizeBytes   int64
	ContentType string
	Exists      bool
}

var (
	ErrObjectExists   = errors.New("object already exists")
	ErrObjectNotFound = errors.New("object not found")
	ErrInvalidKey     = errors.New("invalid object key")
	ErrUnavailable    = errors.New("object store is unavailable")
)

type Client struct {
	client         *s3.Client
	presignClient  *s3.PresignClient
	publicEndpoint *url.URL
	bucket         string
	root           string
	pathStyle      bool
}

// New only constructs SDK clients. A public endpoint is optional for services
// that read private objects through the API.
func New(cfg Config) (*Client, error) {
	if err := cfg.validate(); err != nil {
		return nil, err
	}
	creds := credentials.NewStaticCredentialsProvider(cfg.AccessKey, cfg.SecretKey, "")
	newClient := func(endpoint string) *s3.Client {
		return s3.New(s3.Options{
			Region:       cfg.Region,
			Credentials:  creds,
			BaseEndpoint: aws.String(endpoint),
			UsePathStyle: cfg.PathStyle,
		})
	}
	c := &Client{client: newClient(cfg.Endpoint), bucket: cfg.Bucket, pathStyle: cfg.PathStyle}
	if cfg.Prefix != "" {
		c.root = cfg.Prefix + "/"
	}
	if cfg.PresignEndpoint != "" {
		c.publicEndpoint, _ = url.Parse(cfg.PresignEndpoint) // validated above
		c.presignClient = s3.NewPresignClient(newClient(cfg.PresignEndpoint))
	}
	return c, nil
}

type s3Store struct {
	backend *Client
	prefix  string
}

// Namespace limits every operation, including listing and signing, to a
// single server-defined directory. An unconfigured client gives a nil Store.
func (c *Client) Namespace(name string) Store {
	if c == nil || !validKey(name) || strings.Contains(name, "/") {
		return nil
	}
	return &s3Store{backend: c, prefix: c.root + name + "/"}
}

func validKey(key string) bool {
	return key != "." && fs.ValidPath(key) && !strings.Contains(key, `\`) && !strings.ContainsFunc(key, unicode.IsControl)
}

func (s *s3Store) Put(ctx context.Context, key string, body io.Reader, contentType string) error {
	if !validKey(key) {
		return ErrInvalidKey
	}
	input := &s3.PutObjectInput{
		Bucket:      aws.String(s.backend.bucket),
		Key:         aws.String(s.prefix + key),
		Body:        body,
		IfNoneMatch: aws.String("*"),
	}
	if contentType != "" {
		input.ContentType = aws.String(contentType)
	}
	_, err := s.backend.client.PutObject(ctx, input)
	var apiErr smithy.APIError
	if errors.As(err, &apiErr) && (apiErr.ErrorCode() == "PreconditionFailed" || apiErr.ErrorCode() == "ConditionalRequestConflict") {
		return ErrObjectExists
	}
	return err
}

func (s *s3Store) Get(ctx context.Context, key string) (io.ReadCloser, error) {
	if !validKey(key) {
		return nil, ErrInvalidKey
	}
	out, err := s.backend.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.backend.bucket),
		Key:    aws.String(s.prefix + key),
	})
	if err != nil {
		return nil, translateS3Error(err)
	}
	return out.Body, nil
}

func (s *s3Store) Head(ctx context.Context, key string) (ObjectMeta, error) {
	if !validKey(key) {
		return ObjectMeta{}, ErrInvalidKey
	}
	out, err := s.backend.client.HeadObject(ctx, &s3.HeadObjectInput{
		Bucket: aws.String(s.backend.bucket),
		Key:    aws.String(s.prefix + key),
	})
	if err != nil {
		translated := translateS3Error(err)
		if errors.Is(translated, ErrObjectNotFound) {
			return ObjectMeta{Exists: false}, nil
		}
		return ObjectMeta{}, translated
	}
	meta := ObjectMeta{Exists: true}
	if out.ContentLength != nil {
		meta.SizeBytes = *out.ContentLength
	}
	if out.ContentType != nil {
		meta.ContentType = *out.ContentType
	}
	return meta, nil
}

func (s *s3Store) Delete(ctx context.Context, key string) error {
	if !validKey(key) {
		return ErrInvalidKey
	}
	_, err := s.backend.client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(s.backend.bucket),
		Key:    aws.String(s.prefix + key),
	})
	return err
}

func (s *s3Store) CanPresign() bool { return s.backend.presignClient != nil }

func (s *s3Store) PresignGet(ctx context.Context, key string, ttl time.Duration) (string, error) {
	if !validKey(key) {
		return "", ErrInvalidKey
	}
	if !s.CanPresign() {
		return "", ErrUnavailable
	}
	out, err := s.backend.presignClient.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(s.backend.bucket),
		Key:    aws.String(s.prefix + key),
	}, s3.WithPresignExpires(ttl))
	if err != nil {
		return "", err
	}
	signed, err := url.Parse(out.URL)
	expected := s.backend.publicEndpoint
	if err != nil || signed.Scheme != expected.Scheme {
		return "", errors.New("invalid presigned URL")
	}
	virtualHost := !s.backend.pathStyle && strings.EqualFold(signed.Host, s.backend.bucket+"."+expected.Host)
	if !virtualHost && !strings.EqualFold(signed.Host, expected.Host) {
		return "", errors.New("presigned URL host differs from configured endpoint")
	}
	return out.URL, nil
}

func (s *s3Store) List(ctx context.Context, prefix string, maxKeys int) ([]string, error) {
	if prefix != "" && !validKey(strings.TrimSuffix(prefix, "/")) {
		return nil, ErrInvalidKey
	}
	if maxKeys <= 0 {
		return nil, nil
	}
	keys := make([]string, 0)
	input := &s3.ListObjectsV2Input{
		Bucket:  aws.String(s.backend.bucket),
		Prefix:  aws.String(s.prefix + prefix),
		MaxKeys: aws.Int32(int32(min(maxKeys, 1000))),
	}
	for {
		out, err := s.backend.client.ListObjectsV2(ctx, input)
		if err != nil {
			return nil, err
		}
		for _, object := range out.Contents {
			if object.Key != nil {
				relative, ok := strings.CutPrefix(*object.Key, s.prefix)
				if !ok || !validKey(relative) || !strings.HasPrefix(relative, prefix) {
					return nil, ErrInvalidKey
				}
				keys = append(keys, relative)
			}
			if len(keys) >= maxKeys {
				return keys, nil
			}
		}
		if out.IsTruncated == nil || !*out.IsTruncated || out.NextContinuationToken == nil {
			return keys, nil
		}
		input.ContinuationToken = out.NextContinuationToken
	}
}

func translateS3Error(err error) error {
	var notFound *s3types.NotFound
	if errors.As(err, &notFound) {
		return ErrObjectNotFound
	}
	var noSuchKey *s3types.NoSuchKey
	if errors.As(err, &noSuchKey) {
		return ErrObjectNotFound
	}
	// HeadObject answers a missing key with a bare 404 in several S3-compatible
	// implementations, without a typed error body.
	var apiErr smithy.APIError
	if errors.As(err, &apiErr) && apiErr.ErrorCode() == "NoSuchBucket" {
		return err
	}
	var response interface{ HTTPStatusCode() int }
	if errors.As(err, &response) && response.HTTPStatusCode() == 404 {
		return ErrObjectNotFound
	}
	return err
}

// Check probes the namespace without listing any sibling objects.
func Check(ctx context.Context, store Store) error {
	if store == nil {
		return ErrUnavailable
	}
	probeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	_, err := store.List(probeCtx, "", 1)
	if err != nil {
		return fmt.Errorf("bucket probe failed: %w", err)
	}
	return nil
}
