package codey_market

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
)

// Catalog signing. Ed25519 over the fixed ASCII domain prefix followed by the
// exact snapshot bytes; see contract/v1/field-dictionary.md. The signer is a
// narrow boundary: it receives already-final bytes and never sees the object
// store or the database.

const SignDomainPrefix = "codey-market-catalog-v1\n"

type Signer interface {
	KeyId() string
	Sign(payload []byte) (signatureBase64 string, err error)
	PublicKeyBase64() string
}

type ed25519Signer struct {
	keyId string
	priv  ed25519.PrivateKey
	pub   ed25519.PublicKey
}

// DecodeEd25519Seed parses a base64 Ed25519 seed (32 bytes) as produced for
// the contract test key.
func DecodeEd25519Seed(seedBase64 string) (ed25519.PrivateKey, error) {
	seed, err := base64.StdEncoding.DecodeString(seedBase64)
	if err != nil {
		return nil, fmt.Errorf("invalid base64: %w", err)
	}
	if len(seed) != ed25519.SeedSize {
		return nil, fmt.Errorf("seed must decode to %d bytes, got %d", ed25519.SeedSize, len(seed))
	}
	return ed25519.NewKeyFromSeed(seed), nil
}

func NewEd25519Signer(keyId string, seedBase64 string) (Signer, error) {
	priv, err := DecodeEd25519Seed(seedBase64)
	if err != nil {
		return nil, err
	}
	pub, ok := priv.Public().(ed25519.PublicKey)
	if !ok {
		return nil, errors.New("ed25519 public key derivation failed")
	}
	return &ed25519Signer{keyId: keyId, priv: priv, pub: pub}, nil
}

func (s *ed25519Signer) KeyId() string { return s.keyId }

func (s *ed25519Signer) PublicKeyBase64() string {
	return base64.StdEncoding.EncodeToString(s.pub)
}

func (s *ed25519Signer) Sign(payload []byte) (string, error) {
	message := make([]byte, 0, len(SignDomainPrefix)+len(payload))
	message = append(message, SignDomainPrefix...)
	message = append(message, payload...)
	signature := ed25519.Sign(s.priv, message)
	return base64.StdEncoding.EncodeToString(signature), nil
}

// VerifyCatalogSignature is the reference check used by the contract tests:
// the desktop performs this exact verification before parsing a snapshot.
func VerifyCatalogSignature(publicKeyBase64, payloadBase64, signatureBase64 string) error {
	pub, err := base64.StdEncoding.DecodeString(publicKeyBase64)
	if err != nil || len(pub) != ed25519.PublicKeySize {
		return errors.New("invalid public key")
	}
	payload, err := base64.StdEncoding.DecodeString(payloadBase64)
	if err != nil {
		return errors.New("invalid payload encoding")
	}
	signature, err := base64.StdEncoding.DecodeString(signatureBase64)
	if err != nil || len(signature) != ed25519.SignatureSize {
		return errors.New("invalid signature encoding")
	}
	message := make([]byte, 0, len(SignDomainPrefix)+len(payload))
	message = append(message, SignDomainPrefix...)
	message = append(message, payload...)
	if !ed25519.Verify(pub, message, signature) {
		return errors.New("signature verification failed")
	}
	return nil
}

// LoadSigner builds the configured signer. When no production key is set but
// the operator explicitly opted into the contract test seed, the signer is
// built from that public seed; this path is for development only.
func LoadSigner(cfg Config) (Signer, error) {
	seed := cfg.SigningPrivateKeyB64
	if seed == "" {
		if !cfg.AllowTestSigningKey {
			return nil, errors.New("no signing key configured")
		}
		seed = TestSigningSeedBase64
	}
	return NewEd25519Signer(cfg.SigningKeyId, seed)
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
