package model

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"math/big"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"

	"gorm.io/gorm"
)

var (
	ErrDesktopAuthInvalid    = errors.New("the desktop authorization code is invalid or expired")
	ErrDesktopAuthNotOwner   = errors.New("the desktop authorization belongs to another account")
	ErrDesktopAuthConsumed   = errors.New("the desktop authorization was already completed")
	ErrDesktopAuthNotPending = errors.New("the desktop authorization is no longer pending")
)

// DesktopAuthRequest is one browser-authorized desktop sign-in (§5.3).
// Only the hash of the poll token is stored: the token is the bearer secret
// the desktop uses to claim the session. The user code is intentionally
// short-lived and shown to the user; it is never written to audit logs.
type DesktopAuthRequest struct {
	Id                  int    `json:"id"`
	UserCode            string `json:"-" gorm:"type:varchar(16);not null;index"`
	PollTokenHash       string `json:"-" gorm:"type:varchar(64);not null;uniqueIndex"`
	InstallationId      string `json:"-" gorm:"type:varchar(128);not null"`
	DeviceName          string `json:"device_name" gorm:"type:varchar(128);not null"`
	Status              string `json:"status" gorm:"type:varchar(16);not null;index"`
	UserId              int    `json:"user_id" gorm:"index;not null;default:0"`
	ApprovedAuthVersion int64  `json:"-" gorm:"bigint;not null;default:0"`
	ApprovedIp          string `json:"-" gorm:"type:varchar(64)"`
	ApprovedUserAgent   string `json:"-" gorm:"type:varchar(512)"`
	// RequestIp is the address the desktop asked from; the authorize page shows
	// it next to the device name so the user can spot a foreign request.
	RequestIp  string `json:"-" gorm:"type:varchar(64)"`
	ExpiresAt  int64  `json:"expires_at" gorm:"bigint;not null;index"`
	ApprovedAt int64  `json:"approved_at" gorm:"bigint;not null;default:0"`
	ConsumedAt int64  `json:"consumed_at" gorm:"bigint;not null;default:0"`
	CreatedAt  int64  `json:"created_at"`
	UpdatedAt  int64  `json:"updated_at"`
}

func (request *DesktopAuthRequest) TableName() string {
	return "desktop_auth_requests"
}

// HashDesktopPollToken returns the stored form of a poll token.
func HashDesktopPollToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func randomDesktopAuthString(length int) (string, error) {
	result := make([]byte, 0, length)
	alphabet := constant.DesktopAuthUserCodeAlphabet
	limit := big.NewInt(int64(len(alphabet)))
	for range length {
		index, err := rand.Int(rand.Reader, limit)
		if err != nil {
			return "", err
		}
		result = append(result, alphabet[index.Int64()])
	}
	return string(result), nil
}

// FormatDesktopUserCode renders the raw code as XXXX-XXXX for display.
func FormatDesktopUserCode(raw string) string {
	if len(raw) != constant.DesktopAuthUserCodeLength {
		return raw
	}
	return raw[:4] + "-" + raw[4:]
}

// NormalizeDesktopUserCode accepts the formatted or raw form.
func NormalizeDesktopUserCode(code string) string {
	return strings.ToUpper(strings.ReplaceAll(strings.TrimSpace(code), "-", ""))
}

// CreateDesktopAuthRequest starts a browser authorization. It returns the
// display user code and the raw poll token; only the token hash is stored.
func CreateDesktopAuthRequest(installationId, deviceName, requestIp string, now int64) (*DesktopAuthRequest, string, string, error) {
	rawCode, err := randomDesktopAuthString(constant.DesktopAuthUserCodeLength)
	if err != nil {
		return nil, "", "", err
	}
	pollTokenBytes := make([]byte, 32)
	if _, err := rand.Read(pollTokenBytes); err != nil {
		return nil, "", "", err
	}
	pollToken := hex.EncodeToString(pollTokenBytes)
	// Opportunistically settle and drop long-expired rows; the table stays small.
	ExpireDesktopAuthRequests(now)
	DB.Where("expires_at < ?", now-int64(24*3600)).Delete(&DesktopAuthRequest{})
	request := &DesktopAuthRequest{
		UserCode:       rawCode,
		PollTokenHash:  HashDesktopPollToken(pollToken),
		InstallationId: installationId,
		DeviceName:     deviceName,
		RequestIp:      requestIp,
		Status:         constant.DesktopAuthStatusPending,
		ExpiresAt:      now + constant.DesktopAuthRequestTTLSeconds,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := DB.Create(request).Error; err != nil {
		return nil, "", "", err
	}
	return request, FormatDesktopUserCode(rawCode), pollToken, nil
}

// FindDesktopAuthByPollToken looks a request up by its raw poll token.
func FindDesktopAuthByPollToken(pollToken string) (*DesktopAuthRequest, error) {
	var request DesktopAuthRequest
	if err := DB.Where("poll_token_hash = ?", HashDesktopPollToken(pollToken)).First(&request).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDesktopAuthInvalid
		}
		return nil, err
	}
	return &request, nil
}

// FindLatestDesktopAuthByUserCode returns the most recent request with this
// user code whatever its status, so pages can tell a pending code apart from
// one that was already used, denied, or expired. Once a code's request has
// left pending it never returns to pending, so the latest row is definitive.
func FindLatestDesktopAuthByUserCode(rawCode string) (*DesktopAuthRequest, error) {
	var request DesktopAuthRequest
	err := DB.Where("user_code = ?", NormalizeDesktopUserCode(rawCode)).
		Order("id DESC").First(&request).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDesktopAuthInvalid
		}
		return nil, err
	}
	return &request, nil
}

// pendingDesktopAuth resolves a user code for approval or denial. An unknown
// code and an expired request are both reported as invalid; any other settled
// status is reported as no longer pending.
func pendingDesktopAuth(rawCode string, now int64) (*DesktopAuthRequest, error) {
	request, err := FindLatestDesktopAuthByUserCode(rawCode)
	if err != nil {
		return nil, err
	}
	if request.Status != constant.DesktopAuthStatusPending {
		if request.Status == constant.DesktopAuthStatusExpired || now > request.ExpiresAt {
			return nil, ErrDesktopAuthInvalid
		}
		return nil, ErrDesktopAuthNotPending
	}
	if now > request.ExpiresAt {
		DB.Model(&DesktopAuthRequest{}).
			Where("id = ? AND status = ?", request.Id, constant.DesktopAuthStatusPending).
			Updates(map[string]any{"status": constant.DesktopAuthStatusExpired, "updated_at": now})
		return nil, ErrDesktopAuthInvalid
	}
	return request, nil
}

// ApproveDesktopAuth marks a pending request approved by the signed-in
// browser user. The approver's authentication version is captured so the
// session is issued at the same version when the desktop claims it.
func ApproveDesktopAuth(rawCode string, userId int, authVersion int64, ip, userAgent string, now int64) (*DesktopAuthRequest, error) {
	request, err := pendingDesktopAuth(rawCode, now)
	if err != nil {
		return nil, err
	}
	result := DB.Model(&DesktopAuthRequest{}).
		Where("id = ? AND status = ? AND expires_at >= ?", request.Id, constant.DesktopAuthStatusPending, now).
		Updates(map[string]any{
			"status":                constant.DesktopAuthStatusApproved,
			"user_id":               userId,
			"approved_auth_version": authVersion,
			"approved_ip":           ip,
			"approved_user_agent":   truncateCloudString(userAgent, 512),
			"approved_at":           now,
			"updated_at":            now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, ErrDesktopAuthInvalid
	}
	request.Status = constant.DesktopAuthStatusApproved
	request.UserId = userId
	request.ApprovedAuthVersion = authVersion
	request.ApprovedAt = now
	return request, nil
}

// DenyDesktopAuth marks a pending request denied by the signed-in browser
// user. Requests of other accounts are reported as invalid.
func DenyDesktopAuth(rawCode string, userId int, now int64) error {
	request, err := pendingDesktopAuth(rawCode, now)
	if err != nil {
		return err
	}
	if request.UserId != 0 && request.UserId != userId {
		return ErrDesktopAuthNotOwner
	}
	result := DB.Model(&DesktopAuthRequest{}).
		Where("id = ? AND status = ?", request.Id, constant.DesktopAuthStatusPending).
		Updates(map[string]any{"status": constant.DesktopAuthStatusDenied, "updated_at": now})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrDesktopAuthInvalid
	}
	return nil
}

// ClaimDesktopAuthRequest atomically consumes an approved request exactly
// once. Polling while pending repeats freely; claiming is the single-use step.
// Returns the request when claimed, or nil when there is nothing to claim.
func ClaimDesktopAuthRequest(pollToken string, now int64) (*DesktopAuthRequest, error) {
	request, err := FindDesktopAuthByPollToken(pollToken)
	if err != nil {
		return nil, err
	}
	if request.Status != constant.DesktopAuthStatusApproved {
		return nil, nil
	}
	if now > request.ExpiresAt {
		return nil, nil
	}
	result := DB.Model(&DesktopAuthRequest{}).
		Where("id = ? AND status = ? AND expires_at >= ?", request.Id, constant.DesktopAuthStatusApproved, now).
		Updates(map[string]any{
			"status":      constant.DesktopAuthStatusConsumed,
			"consumed_at": now,
			"updated_at":  now,
		})
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, nil
	}
	request.Status = constant.DesktopAuthStatusConsumed
	request.ConsumedAt = now
	return request, nil
}

// ExpireDesktopAuthRequests transitions overdue pending/approved rows so the
// poll answer becomes expired instead of lingering pending forever.
func ExpireDesktopAuthRequests(now int64) {
	if err := DB.Model(&DesktopAuthRequest{}).
		Where("status IN ? AND expires_at < ?", []string{constant.DesktopAuthStatusPending, constant.DesktopAuthStatusApproved}, now).
		Updates(map[string]any{"status": constant.DesktopAuthStatusExpired, "updated_at": now}).Error; err != nil {
		common.SysLog(common.LogText("failed to expire desktop auth requests: %s", err.Error()))
	}
}

// EffectiveDesktopAuthStatus resolves the status a poll should observe.
func EffectiveDesktopAuthStatus(request *DesktopAuthRequest, now int64) string {
	if (request.Status == constant.DesktopAuthStatusPending || request.Status == constant.DesktopAuthStatusApproved) && now > request.ExpiresAt {
		return constant.DesktopAuthStatusExpired
	}
	return request.Status
}

func truncateCloudString(value string, maxLen int) string {
	if len(value) <= maxLen {
		return value
	}
	return value[:maxLen]
}
