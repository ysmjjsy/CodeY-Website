package codey_market

import (
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

// Startup configuration for the CodeY plugin marketplace. Everything is
// read once from the environment; a disabled or incompletely configured
// market must never break gateway startup, connect to object storage, or
// touch the database, so validation only feeds availability flags.

const (
	EnvEnabled             = "CODEY_MARKET_ENABLED"
	EnvSigningKeyId        = "CODEY_MARKET_SIGNING_KEY_ID"
	EnvSigningPrivateKey   = "CODEY_MARKET_SIGNING_PRIVATE_KEY"
	EnvAllowTestSigningKey = "CODEY_MARKET_ALLOW_TEST_SIGNING_KEY"
	EnvPresignSeconds      = "CODEY_MARKET_PRESIGN_SECONDS"
	EnvSnapshotValidityHrs = "CODEY_MARKET_SNAPSHOT_VALIDITY_HOURS"
	EnvResignerEnabled     = "CODEY_MARKET_BACKGROUND_RESIGNER"
)

// Contract limits mirrored from contract/v1/errors.json. They are protocol
// constants, not operator tunables: the desktop enforces the same numbers.
const (
	LimitMCPBytes       = 262144
	LimitSkillBytes     = 10485760
	LimitPluginBytes    = 52428800
	LimitImageBytes     = 2097152
	LimitUnpackedBytes  = 209715200
	LimitUnpackedFiles  = 2000
	LimitSnapshotBytes  = 8388608
	LimitImagePixels    = 16 * 1024 * 1024 // total decoded pixels per image
	LimitImageDimension = 8192             // max width/height
)

const (
	DefaultSigningKeyId        = "codey-market-v1-test"
	DefaultPresignSeconds      = 300
	DefaultSnapshotValidityHrs = 168
	maxPresignSeconds          = 3600

	// TestSigningSeedBase64 is the public, non-secret test seed from
	// contract/v1/errors.json. It may only ever sign dev catalogs.
	TestSigningSeedBase64 = "eaPomP+x5VSaPwe2omyJ+ELwORvoMDpCSFWFvYLrC6c="
)

type Config struct {
	Enabled bool

	SigningKeyId         string
	SigningPrivateKeyB64 string
	AllowTestSigningKey  bool

	PresignSeconds      int
	SnapshotValidityHrs int
	BackgroundResigner  bool

	ConfigErr error
}

// SignerConfigured reports whether catalog signing is configured.
func (c Config) SignerConfigured() bool {
	return c.Enabled && c.ConfigErr == nil && (c.SigningPrivateKeyB64 != "" || c.AllowTestSigningKey)
}

func LoadConfigFromEnv() Config {
	cfg := Config{
		Enabled:              common.GetEnvOrDefaultBool(EnvEnabled, false),
		SigningKeyId:         common.GetEnvOrDefaultString(EnvSigningKeyId, DefaultSigningKeyId),
		SigningPrivateKeyB64: strings.TrimSpace(common.GetEnvOrDefaultString(EnvSigningPrivateKey, "")),
		AllowTestSigningKey:  common.GetEnvOrDefaultBool(EnvAllowTestSigningKey, false),
		PresignSeconds:       common.GetEnvOrDefault(EnvPresignSeconds, DefaultPresignSeconds),
		SnapshotValidityHrs:  common.GetEnvOrDefault(EnvSnapshotValidityHrs, DefaultSnapshotValidityHrs),
		BackgroundResigner:   common.GetEnvOrDefaultBool(EnvResignerEnabled, true),
	}
	if !cfg.Enabled {
		return cfg
	}
	cfg.ConfigErr = validateConfig(cfg)
	if cfg.ConfigErr != nil {
		common.SysError(common.LogText("codey market configuration is invalid: %s", cfg.ConfigErr.Error()))
	}
	if cfg.AllowTestSigningKey && (cfg.SigningPrivateKeyB64 == "" || cfg.SigningPrivateKeyB64 == TestSigningSeedBase64) {
		common.SysLog(common.LogText("codey market uses the PUBLIC contract test signing key; never enable this outside development"))
	}
	return cfg
}

func validateConfig(cfg Config) error {
	if cfg.PresignSeconds <= 0 || cfg.PresignSeconds > maxPresignSeconds {
		return fmt.Errorf("presign seconds must be between 1 and %d", maxPresignSeconds)
	}
	if cfg.SnapshotValidityHrs < 1 || cfg.SnapshotValidityHrs > 24*30 {
		return errors.New("snapshot validity hours must be between 1 and 720")
	}
	if len(cfg.SigningKeyId) == 0 || len(cfg.SigningKeyId) > 80 {
		return errors.New("invalid signing key id")
	}
	if cfg.SigningPrivateKeyB64 != "" {
		key, err := DecodeEd25519Seed(cfg.SigningPrivateKeyB64)
		if err != nil {
			return fmt.Errorf("signing private key: %w", err)
		}
		if base64.StdEncoding.EncodeToString(key.Seed()) == TestSigningSeedBase64 && !cfg.AllowTestSigningKey {
			return errors.New("development test signing key requires explicit opt-in")
		}
		return nil
	}
	if cfg.AllowTestSigningKey {
		return nil
	}
	return errors.New("no signing key configured; publishing is disabled until CODEY_MARKET_SIGNING_PRIVATE_KEY is set")
}
