package model

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// The CodeY plugin marketplace owns its published catalog here: extensions,
// immutable releases, object references, signed catalog snapshots and the
// action/audit log. The gateway never executes these artifacts; it only
// reviews, signs and distributes them. Structured multi-value fields are
// stored as JSON text columns through the common JSON helpers because none of
// the supported databases (SQLite, MySQL >= 5.7.8, PostgreSQL >= 9.6) share a
// portable JSON column type or query syntax.

const (
	CodeyMarketKindSkill  = "skill"
	CodeyMarketKindMCP    = "mcp"
	CodeyMarketKindPlugin = "plugin"

	CodeyMarketDistributionBundled = "bundled"
	CodeyMarketDistributionMarket  = "market"

	CodeyMarketExtensionStatusDraft    = "draft"
	CodeyMarketExtensionStatusListed   = "listed"
	CodeyMarketExtensionStatusUnlisted = "unlisted"

	CodeyMarketReleaseStatusDraft         = "draft"
	CodeyMarketReleaseStatusValidating    = "validating"
	CodeyMarketReleaseStatusInvalid       = "invalid"
	CodeyMarketReleaseStatusReady         = "ready"
	CodeyMarketReleaseStatusPendingReview = "pending_review"
	CodeyMarketReleaseStatusApproved      = "approved"
	CodeyMarketReleaseStatusRejected      = "rejected"
	CodeyMarketReleaseStatusPublished     = "published"
	CodeyMarketReleaseStatusRevoked       = "revoked"

	CodeyMarketPayloadSkillZip  = "skill-zip"
	CodeyMarketPayloadMCPJSON   = "mcp-json"
	CodeyMarketPayloadPluginTGZ = "plugin-tgz"

	CodeyMarketAssetPurposePayload     = "payload"
	CodeyMarketAssetPurposeMedia       = "media"
	CodeyMarketAssetPurposeSnapshot    = "snapshot"
	CodeyMarketAssetStatusStaging      = "staging"
	CodeyMarketAssetStatusImmutable    = "immutable"
	CodeyMarketAssetStatusUnreferenced = "unreferenced"
)

var (
	ErrCodeyMarketNotFound         = errors.New("codey market record not found")
	ErrCodeyMarketIdentityConflict = errors.New("codey market identity conflict")
	ErrCodeyMarketRevisionConflict = errors.New("codey market revision conflict")
)

func newCodeyMarketID(prefix string) string {
	buf := make([]byte, 10)
	if _, err := rand.Read(buf); err != nil {
		panic(fmt.Sprintf("codey market id entropy: %v", err))
	}
	return prefix + hex.EncodeToString(buf)
}

// NewCodeyExtensionID returns a stable public extension id, ext_<20 hex>.
func NewCodeyExtensionID() string { return newCodeyMarketID("ext_") }

// NewCodeyReleaseID returns a release id, rel_<20 hex>.
func NewCodeyReleaseID() string { return newCodeyMarketID("rel_") }

// NewCodeyUploadID returns a staging upload id, upl_<20 hex>.
func NewCodeyUploadID() string { return newCodeyMarketID("upl_") }

// NewCodeyAssetID returns a media asset id, med_<20 hex>.
func NewCodeyAssetID() string { return newCodeyMarketID("med_") }

// CodeyMarketExtension is one stable public identity in the marketplace.
// Kind, slug and distribution never change after creation. The draft metadata
// columns are editable; PublishedMeta carries a JSON snapshot of the metadata
// the current catalog revision exposes, so readers never see a live draft.
type CodeyMarketExtension struct {
	Id                 int     `json:"id" gorm:"primaryKey"`
	ExtensionId        string  `json:"extension_id" gorm:"type:varchar(128);uniqueIndex"`
	Kind               string  `json:"kind" gorm:"type:varchar(16);uniqueIndex:idx_codey_ext_runtime;index"`
	Slug               string  `json:"slug" gorm:"type:varchar(80);uniqueIndex"`
	RuntimeKey         *string `json:"runtime_key,omitempty" gorm:"type:varchar(160);uniqueIndex:idx_codey_ext_runtime"`
	Distribution       string  `json:"distribution" gorm:"type:varchar(16)"`
	Status             string  `json:"status" gorm:"type:varchar(16);index"`
	DisplayName        string  `json:"display_name" gorm:"type:text"`
	Summary            string  `json:"summary" gorm:"type:text"`
	Publisher          string  `json:"publisher" gorm:"type:text"`
	Description        string  `json:"description" gorm:"type:text"`
	Category           string  `json:"category" gorm:"type:varchar(40)"`
	Icon               string  `json:"icon" gorm:"type:varchar(160)"`
	Tags               string  `json:"tags" gorm:"type:text"`
	Screenshots        string  `json:"screenshots" gorm:"type:text"`
	Rank               int     `json:"rank"`
	Featured           bool    `json:"featured"`
	EditRevision       int64   `json:"edit_revision"`
	ContentRevision    int64   `json:"content_revision"`
	PublishedReleaseId string  `json:"published_release_id" gorm:"type:varchar(32)"`
	PublishedMeta      string  `json:"published_meta"`
	CreatedBy          int     `json:"created_by"`
	CreatedAt          int64   `json:"created_at" gorm:"type:bigint"`
	UpdatedAt          int64   `json:"updated_at" gorm:"type:bigint"`
}

func (CodeyMarketExtension) TableName() string { return "codey_extensions" }

// GetTags decodes the JSON tag list. A malformed value reads as no tags.
func (e *CodeyMarketExtension) GetTags() []string {
	tags := make([]string, 0)
	if strings.TrimSpace(e.Tags) == "" {
		return tags
	}
	if err := common.UnmarshalJsonStr(e.Tags, &tags); err != nil {
		return []string{}
	}
	return tags
}

// GetScreenshots decodes the JSON screenshot asset id list.
func (e *CodeyMarketExtension) GetScreenshots() []string {
	items := make([]string, 0)
	if strings.TrimSpace(e.Screenshots) == "" {
		return items
	}
	if err := common.UnmarshalJsonStr(e.Screenshots, &items); err != nil {
		return []string{}
	}
	return items
}

// CodeyMarketRelease is one immutable version line of an extension. The
// payload columns describe the exact bytes the client downloads; the staging
// columns track the upload the validation pipeline last accepted.
type CodeyMarketRelease struct {
	Id                  int    `json:"id" gorm:"primaryKey"`
	ReleaseId           string `json:"release_id" gorm:"type:varchar(32);uniqueIndex"`
	ExtensionId         string `json:"extension_id" gorm:"type:varchar(128);uniqueIndex:idx_codey_rel_ext_version;index"`
	Version             string `json:"version" gorm:"type:varchar(32);uniqueIndex:idx_codey_rel_ext_version"`
	Status              string `json:"status" gorm:"type:varchar(24);index"`
	MinCodeYVersion     string `json:"min_codey_version" gorm:"type:varchar(24)"`
	Targets             string `json:"targets" gorm:"type:text"`
	Changelog           string `json:"changelog" gorm:"type:text"`
	PayloadFormat       string `json:"payload_format" gorm:"type:varchar(24)"`
	PayloadSha256       string `json:"payload_sha256" gorm:"type:varchar(80)"`
	PayloadSizeBytes    int64  `json:"payload_size_bytes" gorm:"type:bigint"`
	PayloadFacts        string `json:"payload_facts" gorm:"type:text"`
	ManifestSha256      string `json:"manifest_sha256" gorm:"type:varchar(80)"`
	ManifestBytes       string `json:"manifest_bytes" gorm:"type:text"`
	ReleaseObjectKey    string `json:"release_object_key" gorm:"type:varchar(512)"`
	StagingObjectKey    string `json:"staging_object_key" gorm:"type:varchar(512)"`
	StagingUploadId     string `json:"staging_upload_id" gorm:"type:varchar(32)"`
	ValidationReport    string `json:"validation_report"`
	ValidationErrorCode string `json:"validation_error_code" gorm:"type:varchar(48)"`
	EditRevision        int64  `json:"edit_revision"`
	ApprovedSha256      string `json:"approved_sha256" gorm:"type:varchar(80)"`
	ApprovedMetaRev     int64  `json:"approved_meta_revision" gorm:"type:bigint"`
	ApprovedBy          int    `json:"approved_by"`
	ApprovedAt          int64  `json:"approved_at" gorm:"type:bigint"`
	ApprovalNote        string `json:"approval_note" gorm:"type:varchar(1024)"`
	RejectionReason     string `json:"rejection_reason" gorm:"type:varchar(1024)"`
	PublishedAt         int64  `json:"published_at" gorm:"type:bigint"`
	CatalogRevision     int64  `json:"catalog_revision" gorm:"type:bigint"`
	RevokedAt           int64  `json:"revoked_at" gorm:"type:bigint"`
	RevokeReasonCode    string `json:"revoke_reason_code" gorm:"type:varchar(40)"`
	RevokeReason        string `json:"revoke_reason" gorm:"type:varchar(1024)"`
	CreatedBy           int    `json:"created_by"`
	CreatedAt           int64  `json:"created_at" gorm:"type:bigint"`
	UpdatedAt           int64  `json:"updated_at" gorm:"type:bigint"`
}

func (CodeyMarketRelease) TableName() string { return "codey_extension_releases" }

// GetTargets decodes the JSON target list.
func (r *CodeyMarketRelease) GetTargets() []string {
	targets := make([]string, 0)
	if strings.TrimSpace(r.Targets) == "" {
		return targets
	}
	if err := common.UnmarshalJsonStr(r.Targets, &targets); err != nil {
		return []string{}
	}
	return targets
}

// CodeyMarketAsset references one object in the marketplace bucket. Uploads
// start as staging rows scoped by upload id; publishing copies or rewrites
// them under immutable keys.
type CodeyMarketAsset struct {
	Id           int    `json:"id" gorm:"primaryKey"`
	AssetId      string `json:"asset_id" gorm:"type:varchar(32);uniqueIndex"`
	UploadId     string `json:"upload_id" gorm:"type:varchar(32);index"`
	ObjectKey    string `json:"object_key" gorm:"type:varchar(512);uniqueIndex"`
	Purpose      string `json:"purpose" gorm:"type:varchar(24);index"`
	ContentType  string `json:"content_type" gorm:"type:varchar(80)"`
	Sha256       string `json:"sha256" gorm:"type:varchar(80)"`
	SizeBytes    int64  `json:"size_bytes" gorm:"type:bigint"`
	Status       string `json:"status" gorm:"type:varchar(24);index:idx_codey_asset_status_expires"`
	CreatedBy    int    `json:"created_by"`
	CreatedAt    int64  `json:"created_at" gorm:"type:bigint"`
	ExpiresAt    int64  `json:"expires_at" gorm:"type:bigint;index:idx_codey_asset_status_expires"`
	ReferencedAt int64  `json:"referenced_at" gorm:"type:bigint"`
}

func (CodeyMarketAsset) TableName() string { return "codey_extension_assets" }

// CodeyMarketCategory is a stable category key with localized titles.
type CodeyMarketCategory struct {
	Id        int    `json:"id" gorm:"primaryKey"`
	Key       string `json:"key" gorm:"type:varchar(40);uniqueIndex"`
	Kind      string `json:"kind" gorm:"type:varchar(16)"`
	Title     string `json:"title" gorm:"type:text"`
	Sort      int    `json:"sort"`
	CreatedAt int64  `json:"created_at" gorm:"type:bigint"`
	UpdatedAt int64  `json:"updated_at" gorm:"type:bigint"`
}

func (CodeyMarketCategory) TableName() string { return "codey_extension_categories" }

// CodeyMarketCategoryLink joins extensions to categories. The extension's
// primary Category column is what the snapshot serializes; links support the
// operator-side management and future multi-category filtering.
type CodeyMarketCategoryLink struct {
	Id          int    `json:"id" gorm:"primaryKey"`
	ExtensionId string `json:"extension_id" gorm:"type:varchar(128);uniqueIndex:idx_codey_cat_link"`
	CategoryKey string `json:"category_key" gorm:"type:varchar(40);uniqueIndex:idx_codey_cat_link"`
	CreatedAt   int64  `json:"created_at" gorm:"type:bigint"`
}

func (CodeyMarketCategoryLink) TableName() string { return "codey_extension_category_links" }

// CodeyMarketSnapshot is one immutable signed catalog revision. SnapshotJSON
// stores the exact bytes the signature covers; serving never re-serializes.
type CodeyMarketSnapshot struct {
	Id              int    `json:"id" gorm:"primaryKey"`
	Revision        int64  `json:"revision" gorm:"type:bigint;uniqueIndex"`
	SnapshotJSON    string `json:"snapshot_json"`
	DetailsJSON     string `json:"-"`
	Sha256          string `json:"sha256" gorm:"type:varchar(80)"`
	KeyId           string `json:"key_id" gorm:"type:varchar(80)"`
	SignatureBase64 string `json:"signature_base64" gorm:"type:varchar(256)"`
	IssuedAt        int64  `json:"issued_at" gorm:"type:bigint"`
	ExpiresAt       int64  `json:"expires_at" gorm:"type:bigint"`
	ArtifactKey     string `json:"artifact_key" gorm:"type:varchar(512)"`
	Reason          string `json:"reason" gorm:"type:varchar(64)"`
	CreatedBy       int    `json:"created_by"`
	CreatedAt       int64  `json:"created_at" gorm:"type:bigint"`
}

func (CodeyMarketSnapshot) TableName() string { return "codey_market_snapshots" }

// CodeyMarketHead is the single live catalog pointer. Exactly one row exists
// (RowKey = 1); every catalog advance locks it inside its transaction, which
// serializes concurrent publishers on every supported database.
type CodeyMarketHead struct {
	Id              int    `json:"id" gorm:"primaryKey"`
	RowKey          int    `json:"row_key" gorm:"uniqueIndex"`
	CatalogRevision int64  `json:"catalog_revision" gorm:"type:bigint"`
	SnapshotId      int    `json:"snapshot_id"`
	UpdatedAt       int64  `json:"updated_at" gorm:"type:bigint"`
	UpdatedBy       string `json:"updated_by" gorm:"type:varchar(64)"`
}

func (CodeyMarketHead) TableName() string { return "codey_market_head" }

// CodeyMarketAction is the append-only audit and idempotency ledger. Every
// state-changing request writes exactly one row in the same transaction as
// the state change; replaying an idempotency key returns the stored result.
type CodeyMarketAction struct {
	Id             int     `json:"id" gorm:"primaryKey"`
	Action         string  `json:"action" gorm:"type:varchar(40);index"`
	ActorUserId    int     `json:"actor_user_id" gorm:"index"`
	ExtensionId    string  `json:"extension_id" gorm:"type:varchar(128);index"`
	ReleaseId      string  `json:"release_id" gorm:"type:varchar(32);index"`
	Reason         string  `json:"reason" gorm:"type:varchar(1024)"`
	RequestHash    string  `json:"request_hash" gorm:"type:varchar(80)"`
	IdempotencyKey *string `json:"idempotency_key,omitempty" gorm:"type:varchar(128);uniqueIndex"`
	BeforeRevision int64   `json:"before_revision" gorm:"type:bigint"`
	AfterRevision  int64   `json:"after_revision" gorm:"type:bigint"`
	Result         string  `json:"result" gorm:"type:varchar(24)"`
	ResultData     string  `json:"result_data"`
	CreatedAt      int64   `json:"created_at" gorm:"type:bigint;index"`
}

func (CodeyMarketAction) TableName() string { return "codey_market_actions" }

// EnsureCodeyMarketHead creates the singleton head row when it is missing.
func EnsureCodeyMarketHead() error {
	return DB.Clauses(clause.OnConflict{DoNothing: true}).Create(&CodeyMarketHead{RowKey: 1, UpdatedAt: time.Now().Unix(), UpdatedBy: "init"}).Error
}

func GetCodeyMarketHead(tx *gorm.DB) (CodeyMarketHead, error) {
	var head CodeyMarketHead
	query := DB
	if tx != nil {
		query = tx
	}
	err := query.Where("row_key = 1").First(&head).Error
	return head, err
}
