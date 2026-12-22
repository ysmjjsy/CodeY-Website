package codey_market

import (
	"errors"
	"net/http"
)

// Machine-readable error codes from contract/v1/errors.json. Clients branch
// on Code; Message is display fallback text. Codes keep their contract HTTP
// status; the controllers map MarketError straight onto the envelope.
const (
	ErrCodeInvalidPackage     = "invalid-package"
	ErrCodeIdentityConflict   = "identity-conflict"
	ErrCodeRevisionConflict   = "revision-conflict"
	ErrCodeReviewStale        = "review-stale"
	ErrCodeIncompatibleClient = "incompatible-client"
	ErrCodeReleaseUnavailable = "release-unavailable"
	ErrCodeReleaseRevoked     = "release-revoked"
	ErrCodeIntegrityMismatch  = "integrity-mismatch"
	ErrCodeMarketOffline      = "market-offline"
	ErrCodePermissionDenied   = "permission-denied"
	ErrCodeUnauthorized       = "unauthorized"
	ErrCodeNotFound           = "not-found"
	ErrCodeInvalidRequest     = "invalid-request"
	ErrCodeRateLimited        = "rate-limited"
)

var errorCodeStatus = map[string]int{
	ErrCodeInvalidPackage:     http.StatusBadRequest,
	ErrCodeIdentityConflict:   http.StatusConflict,
	ErrCodeRevisionConflict:   http.StatusConflict,
	ErrCodeReviewStale:        http.StatusConflict,
	ErrCodeIncompatibleClient: http.StatusUpgradeRequired,
	ErrCodeReleaseUnavailable: http.StatusNotFound,
	ErrCodeReleaseRevoked:     http.StatusGone,
	ErrCodeIntegrityMismatch:  http.StatusConflict,
	ErrCodeMarketOffline:      http.StatusServiceUnavailable,
	ErrCodePermissionDenied:   http.StatusForbidden,
	ErrCodeUnauthorized:       http.StatusUnauthorized,
	ErrCodeNotFound:           http.StatusNotFound,
	ErrCodeInvalidRequest:     http.StatusBadRequest,
	ErrCodeRateLimited:        http.StatusTooManyRequests,
}

// MarketError is the typed failure every market handler returns. Data carries
// safe machine-readable context such as releaseId or the current catalog
// revision; it never contains presigned URLs, credentials, or upload bytes.
type MarketError struct {
	Code    string
	Message string
	Data    map[string]any
	Cause   error
}

func (e *MarketError) Error() string {
	return e.Message
}

func (e *MarketError) Unwrap() error { return e.Cause }

func (e *MarketError) Status() int {
	if status, ok := errorCodeStatus[e.Code]; ok {
		return status
	}
	return http.StatusInternalServerError
}

func newError(code, message string) *MarketError {
	return &MarketError{Code: code, Message: message}
}

func wrapError(code, message string, cause error) *MarketError {
	return &MarketError{Code: code, Message: message, Cause: cause}
}

func invalidRequest(message string) *MarketError {
	return newError(ErrCodeInvalidRequest, message)
}

func notFound(message string) *MarketError {
	return newError(ErrCodeNotFound, message)
}

func revisionConflict(message string) *MarketError {
	return newError(ErrCodeRevisionConflict, message)
}

func marketOffline() *MarketError {
	return newError(ErrCodeMarketOffline, "CodeY market is not available on this server")
}

// AsMarketError normalizes any error into a MarketError. Unknown errors map
// to a generic internal failure whose details stay server-side.
func AsMarketError(err error) *MarketError {
	if err == nil {
		return nil
	}
	var marketErr *MarketError
	if errors.As(err, &marketErr) {
		return marketErr
	}
	return &MarketError{
		Code:    "internal-error",
		Message: "internal error",
		Cause:   err,
	}
}
