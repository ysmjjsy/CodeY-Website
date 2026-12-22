package objectstore

import (
	"errors"
	"fmt"
	"net/url"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

// Config belongs to the gateway. Consumers only receive a namespaced Store.
type Config struct {
	Endpoint        string
	PresignEndpoint string
	Region          string
	Bucket          string
	Prefix          string
	PathStyle       bool
	AccessKey       string
	SecretKey       string
}

func LoadConfigFromEnv() Config {
	return Config{
		Endpoint:        common.GetEnvOrDefaultString("S3_ENDPOINT", ""),
		PresignEndpoint: common.GetEnvOrDefaultString("S3_PRESIGN_ENDPOINT", ""),
		Region:          common.GetEnvOrDefaultString("S3_REGION", "us-east-1"),
		Bucket:          common.GetEnvOrDefaultString("S3_BUCKET", ""),
		Prefix:          common.GetEnvOrDefaultString("S3_PREFIX", ""),
		PathStyle:       common.GetEnvOrDefaultBool("S3_PATH_STYLE", true),
		AccessKey:       common.GetEnvOrDefaultString("S3_ACCESS_KEY", ""),
		SecretKey:       common.GetEnvOrDefaultString("S3_SECRET_KEY", ""),
	}
}

func (c Config) validate() error {
	if c.Endpoint == "" || c.Region == "" || c.Bucket == "" || c.AccessKey == "" || c.SecretKey == "" {
		return errors.New("S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY are required")
	}
	if strings.ContainsAny(c.Bucket, "/\\ \t\r\n") || c.Bucket == "." || c.Bucket == ".." {
		return errors.New("invalid S3_BUCKET")
	}
	if c.Prefix != "" && !validKey(c.Prefix) {
		return errors.New("S3_PREFIX must be a relative object prefix without dot segments or a trailing slash")
	}
	for name, endpoint := range map[string]string{"S3_ENDPOINT": c.Endpoint, "S3_PRESIGN_ENDPOINT": c.PresignEndpoint} {
		if endpoint == "" {
			continue
		}
		u, err := url.Parse(endpoint)
		if err != nil || u.Hostname() == "" || u.User != nil || (u.Scheme != "http" && u.Scheme != "https") || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" {
			return fmt.Errorf("%s must be an absolute HTTP(S) URL without userinfo, query or fragment", name)
		}
	}
	return nil
}
