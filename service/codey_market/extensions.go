package codey_market

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"gorm.io/gorm"
)

// Extension and release lifecycle. All state transitions run inside a
// transaction that locks the rows they touch, and optimistic concurrency
// (expectedRevision) guards every edit. Idempotent operations resolve their
// key through the action ledger before doing any work.

var localePattern = regexp.MustCompile(`^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$`)
var slugPattern = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$`)
var categoryPattern = regexp.MustCompile(`^[a-z][a-z0-9-]{1,31}$`)
var iconPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$`)
var reasonCodes = []string{"security", "malware", "policy", "legal", "compromised", "other"}
var validTargets = []string{"macos-arm64", "macos-x64", "windows-x64", "windows-arm64", "linux-x64", "linux-arm64"}

const maxTags = 24
const maxTagLen = 64
const maxTextLen = 4000
const maxSummaryLen = 4000
const maxPublisherLen = 4000

type Actor struct {
	UserId int
}

// ---------- request shapes ----------

type ExtensionInput struct {
	Kind        string        `json:"kind"`
	Slug        string        `json:"slug"`
	RuntimeKey  string        `json:"runtimeKey"`
	DisplayName LocalizedText `json:"displayName"`
	Summary     LocalizedText `json:"summary"`
	Publisher   LocalizedText `json:"publisher"`
	Description LocalizedText `json:"description"`
	Category    string        `json:"category"`
	Icon        string        `json:"icon"`
	Tags        []string      `json:"tags"`
	Screenshots []string      `json:"screenshots"`
	Rank        int           `json:"rank"`
	Featured    bool          `json:"featured"`
}

type ExtensionPatch struct {
	ExpectedRevision int64          `json:"expectedRevision"`
	DisplayName      *LocalizedText `json:"displayName"`
	Summary          *LocalizedText `json:"summary"`
	Publisher        *LocalizedText `json:"publisher"`
	Description      *LocalizedText `json:"description"`
	Category         *string        `json:"category"`
	Icon             *string        `json:"icon"`
	Tags             *[]string      `json:"tags"`
	Screenshots      *[]string      `json:"screenshots"`
	Rank             *int           `json:"rank"`
	Featured         *bool          `json:"featured"`
}

type ReleaseInput struct {
	Version         string        `json:"version"`
	MinCodeYVersion string        `json:"minCodeYVersion"`
	Targets         []string      `json:"targets"`
	Changelog       LocalizedText `json:"changelog"`
}

type PublishInput struct {
	ExpectedRevision *int64 `json:"expectedRevision"`
}

type ReviewInput struct {
	ExpectedRevision int64  `json:"expectedRevision"`
	Note             string `json:"note"`
	Reason           string `json:"reason"`
}

type RevokeInput struct {
	ExpectedRevision int64  `json:"expectedRevision"`
	ReasonCode       string `json:"reasonCode"`
	Reason           string `json:"reason"`
}

type CurationItem struct {
	ExtensionId string `json:"extensionId"`
	Rank        *int   `json:"rank"`
	Featured    *bool  `json:"featured"`
	Category    string `json:"category"`
}

type CurationInput struct {
	ExpectedRevision int64          `json:"expectedRevision"`
	Items            []CurationItem `json:"items"`
}

// ---------- validation helpers ----------

func validateKind(kind string) *MarketError {
	if kind != model.CodeyMarketKindSkill && kind != model.CodeyMarketKindMCP && kind != model.CodeyMarketKindPlugin {
		return invalidRequest("kind must be skill, mcp, or plugin")
	}
	return nil
}

func validateLocalized(field string, text LocalizedText, required bool, maxLen int) *MarketError {
	if len(text) == 0 {
		if required {
			return invalidRequest(field + " is required")
		}
		return nil
	}
	hasBase := false
	for locale, value := range text {
		if !localePattern.MatchString(locale) {
			return invalidRequest(field + " has an invalid locale key")
		}
		if strings.TrimSpace(value) == "" {
			return invalidRequest(field + " values must not be empty")
		}
		if utf8.RuneCountInString(value) > maxLen {
			return invalidRequest(fmt.Sprintf("%s values must not exceed %d characters", field, maxLen))
		}
		if locale == "en" || locale == "zh-CN" {
			hasBase = true
		}
	}
	if !hasBase {
		return invalidRequest(field + " must include en or zh-CN entries")
	}
	return nil
}

func validateTags(tags []string) *MarketError {
	if len(tags) > maxTags {
		return invalidRequest(fmt.Sprintf("at most %d tags are allowed", maxTags))
	}
	seen := map[string]bool{}
	for _, tag := range tags {
		trimmed := strings.TrimSpace(tag)
		if trimmed == "" || len(trimmed) > maxTagLen {
			return invalidRequest("tags must be 1-64 characters")
		}
		if seen[trimmed] {
			return invalidRequest("tags must not repeat")
		}
		seen[trimmed] = true
	}
	return nil
}

func validateTargets(targets []string) *MarketError {
	if len(targets) == 0 {
		return invalidRequest("targets must list at least one platform")
	}
	seen := map[string]bool{}
	for _, target := range targets {
		if !slices.Contains(validTargets, target) {
			return invalidRequest("unsupported target platform")
		}
		if seen[target] {
			return invalidRequest("targets must not repeat")
		}
		seen[target] = true
	}
	return nil
}

func normalizeSlug(slug string) string {
	return strings.ToLower(strings.TrimSpace(slug))
}

// ---------- idempotency ----------

// requestHash digests the operation and its payload so a replayed key with a
// different request is refused. Only contract-visible fields participate;
// timestamps and headers do not.
func requestHash(action string, parts ...any) string {
	h := sha256.New()
	fmt.Fprintf(h, "%s\x00", action)
	for _, part := range parts {
		encoded, _ := common.Marshal(part)
		h.Write(encoded)
		h.Write([]byte{0})
	}
	return hex.EncodeToString(h.Sum(nil))
}

// An idempotent replay returns the original projection, even if the release
// has since moved on to a new state.
func resolveIdempotent(key, hash string, dest any) (bool, *MarketError) {
	if len(key) > 128 || strings.TrimSpace(key) == "" {
		return false, invalidRequest("Idempotency-Key must contain 1 to 128 characters")
	}
	var action model.CodeyMarketAction
	err := model.DB.Where("idempotency_key = ?", key).First(&action).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return false, nil
	}
	if err != nil {
		return false, marketOffline()
	}
	if action.RequestHash != hash || action.Result != "success" {
		return false, revisionConflict("Idempotency-Key was used for another request")
	}
	if common.UnmarshalJsonStr(action.ResultData, dest) != nil {
		return false, marketOffline()
	}
	return true, nil
}

// recordAction writes the ledger row. The unique index on idempotency_key
// makes two concurrent identical requests race to one winner.
func recordAction(tx *gorm.DB, action model.CodeyMarketAction) error {
	if action.ResultData == "" {
		action.ResultData = "{}"
	}
	return tx.Create(&action).Error
}

// ---------- serialization ----------

type ExtensionView struct {
	ExtensionId        string        `json:"extensionId"`
	Kind               string        `json:"kind"`
	Slug               string        `json:"slug"`
	RuntimeKey         string        `json:"runtimeKey,omitempty"`
	Distribution       string        `json:"distribution"`
	Status             string        `json:"status"`
	DisplayName        LocalizedText `json:"displayName"`
	Summary            LocalizedText `json:"summary"`
	Publisher          LocalizedText `json:"publisher"`
	Description        LocalizedText `json:"description"`
	Category           string        `json:"category"`
	Icon               string        `json:"icon"`
	Tags               []string      `json:"tags"`
	Screenshots        []string      `json:"screenshots"`
	Rank               int           `json:"rank"`
	Featured           bool          `json:"featured"`
	EditRevision       int64         `json:"editRevision"`
	Revision           int64         `json:"revision"`
	PublishedReleaseId string        `json:"publishedReleaseId,omitempty"`
	LatestVersion      string        `json:"latestVersion,omitempty"`
	CreatedAt          string        `json:"createdAt"`
	UpdatedAt          string        `json:"updatedAt"`
	Releases           []ReleaseView `json:"releases,omitempty"`
}

type ReleaseView struct {
	ReleaseId        string            `json:"releaseId"`
	ExtensionId      string            `json:"extensionId"`
	Version          string            `json:"version"`
	Status           string            `json:"status"`
	MinCodeYVersion  string            `json:"minCodeYVersion"`
	Targets          []string          `json:"targets"`
	Changelog        LocalizedText     `json:"changelog,omitempty"`
	PayloadFormat    string            `json:"payloadFormat,omitempty"`
	PayloadSha256    string            `json:"payloadSha256,omitempty"`
	PayloadSizeBytes int64             `json:"payloadSizeBytes,omitempty"`
	ManifestSha256   string            `json:"manifestSha256,omitempty"`
	Validation       *ValidationReport `json:"validation,omitempty"`
	EditRevision     int64             `json:"editRevision"`
	Revision         int64             `json:"revision"`
	ApprovedBy       int               `json:"approvedBy,omitempty"`
	ApprovedAt       string            `json:"approvedAt,omitempty"`
	RejectionReason  string            `json:"rejectionReason,omitempty"`
	PublishedAt      string            `json:"publishedAt,omitempty"`
	CatalogRevision  int64             `json:"catalogRevision,omitempty"`
	RevokedAt        string            `json:"revokedAt,omitempty"`
	RevokeReasonCode string            `json:"revokeReasonCode,omitempty"`
	RevokeReason     string            `json:"revokeReason,omitempty"`
	CreatedAt        string            `json:"createdAt"`
	UpdatedAt        string            `json:"updatedAt"`
}

func extensionView(e model.CodeyMarketExtension, releases []model.CodeyMarketRelease) ExtensionView {
	view := ExtensionView{
		ExtensionId:  e.ExtensionId,
		Kind:         e.Kind,
		Slug:         e.Slug,
		Distribution: e.Distribution,
		Status:       e.Status,
		DisplayName:  decodeLocalized(e.DisplayName),
		Summary:      decodeLocalized(e.Summary),
		Publisher:    decodeLocalized(e.Publisher),
		Description:  decodeLocalized(e.Description),
		Category:     e.Category,
		Icon:         e.Icon,
		Tags:         e.GetTags(),
		Screenshots:  e.GetScreenshots(),
		Rank:         e.Rank,
		Featured:     e.Featured,
		EditRevision: e.EditRevision, Revision: e.EditRevision,
		PublishedReleaseId: e.PublishedReleaseId,
		CreatedAt:          rfc3339Unix(e.CreatedAt),
		UpdatedAt:          rfc3339Unix(e.UpdatedAt),
	}
	if e.RuntimeKey != nil {
		view.RuntimeKey = *e.RuntimeKey
	}
	if releases != nil {
		view.Releases = make([]ReleaseView, 0, len(releases))
		for _, r := range releases {
			view.Releases = append(view.Releases, releaseView(r))
		}
	}
	return view
}

func releaseView(r model.CodeyMarketRelease) ReleaseView {
	view := ReleaseView{
		ReleaseId:        r.ReleaseId,
		ExtensionId:      r.ExtensionId,
		Version:          r.Version,
		Status:           r.Status,
		MinCodeYVersion:  r.MinCodeYVersion,
		Targets:          r.GetTargets(),
		Changelog:        decodeLocalized(r.Changelog),
		PayloadFormat:    r.PayloadFormat,
		PayloadSha256:    r.PayloadSha256,
		PayloadSizeBytes: r.PayloadSizeBytes,
		ManifestSha256:   r.ManifestSha256,
		EditRevision:     r.EditRevision, Revision: r.EditRevision,
		CreatedAt: rfc3339Unix(r.CreatedAt),
		UpdatedAt: rfc3339Unix(r.UpdatedAt),
	}
	if strings.TrimSpace(r.ValidationReport) != "" {
		report := &ValidationReport{}
		if common.UnmarshalJsonStr(r.ValidationReport, report) == nil {
			view.Validation = report
		}
	}
	if r.ApprovedBy != 0 {
		view.ApprovedBy = r.ApprovedBy
		view.ApprovedAt = rfc3339Unix(r.ApprovedAt)
	}
	if r.RejectionReason != "" {
		view.RejectionReason = r.RejectionReason
	}
	if r.PublishedAt != 0 {
		view.PublishedAt = rfc3339Unix(r.PublishedAt)
		view.CatalogRevision = r.CatalogRevision
	}
	if r.RevokedAt != 0 {
		view.RevokedAt = rfc3339Unix(r.RevokedAt)
		view.RevokeReasonCode = r.RevokeReasonCode
		view.RevokeReason = r.RevokeReason
	}
	return view
}

func localizedJSON(text LocalizedText) string {
	data, _ := common.Marshal(mirrorLocalized(text))
	return string(data)
}

// ---------- extensions ----------

// ListExtensions is the admin listing, including drafts.
func (s *Service) ListExtensions(kind, status, query string, page, pageSize int) (map[string]any, *MarketError) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	tx := model.DB.Model(&model.CodeyMarketExtension{})
	if kind != "" {
		tx = tx.Where("kind = ?", kind)
	}
	if status != "" {
		tx = tx.Where("status = ?", status)
	}
	if query != "" {
		like := "%" + strings.NewReplacer("!", "!!", "%", "!%", "_", "!_").Replace(strings.TrimSpace(query)) + "%"
		tx = tx.Where("(extension_id LIKE ? ESCAPE '!' OR slug LIKE ? ESCAPE '!' OR display_name LIKE ? ESCAPE '!')", like, like, like)
	}
	var total int64
	if err := tx.Count(&total).Error; err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "failed to count extensions", err)
	}
	rows := make([]model.CodeyMarketExtension, 0)
	if err := tx.Order("updated_at DESC").Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&rows).Error; err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "failed to list extensions", err)
	}
	items := make([]ExtensionView, 0, len(rows))
	if len(rows) == 0 {
		return map[string]any{"items": items, "total": total, "page": page, "pageSize": pageSize}, nil
	}
	ids := make([]string, 0, len(rows))
	for _, row := range rows {
		items = append(items, extensionView(row, nil))
		ids = append(ids, row.ExtensionId)
	}
	releases := make([]model.CodeyMarketRelease, 0)
	if err := model.DB.Where("extension_id IN ?", ids).Find(&releases).Error; err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "failed to list extension versions", err)
	}
	byId := make(map[string]model.CodeyMarketRelease, len(releases))
	latest := make(map[string]model.CodeyMarketRelease, len(items))
	for _, release := range releases {
		byId[release.ReleaseId] = release
		current, ok := latest[release.ExtensionId]
		if !ok || compareSemver(release.Version, current.Version) > 0 || (release.Version == current.Version && release.UpdatedAt > current.UpdatedAt) {
			latest[release.ExtensionId] = release
		}
	}
	for i := range items {
		if items[i].PublishedReleaseId != "" {
			if release, ok := byId[items[i].PublishedReleaseId]; ok {
				items[i].LatestVersion = release.Version
				continue
			}
		}
		if release, ok := latest[items[i].ExtensionId]; ok {
			items[i].LatestVersion = release.Version
		}
	}
	return map[string]any{"items": items, "total": total, "page": page, "pageSize": pageSize}, nil
}

// GetExtension returns one extension with its releases.
func (s *Service) GetExtension(extensionId string) (ExtensionView, *MarketError) {
	var ext model.CodeyMarketExtension
	if err := model.DB.Where("extension_id = ?", extensionId).First(&ext).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ExtensionView{}, notFound("extension not found")
		}
		return ExtensionView{}, wrapError(ErrCodeMarketOffline, "failed to load extension", err)
	}
	releases := make([]model.CodeyMarketRelease, 0)
	if err := model.DB.Where("extension_id = ?", extensionId).Find(&releases).Error; err != nil {
		return ExtensionView{}, wrapError(ErrCodeMarketOffline, "failed to load releases", err)
	}
	slices.SortFunc(releases, func(a, b model.CodeyMarketRelease) int {
		return compareSemver(b.Version, a.Version)
	})
	return extensionView(ext, releases), nil
}

// normalizeExtensionInput validates and normalizes extension metadata without
// touching the database. Direct publishing uses it before any upload work.
func normalizeExtensionInput(input ExtensionInput) (ExtensionInput, *MarketError) {
	if err := validateKind(input.Kind); err != nil {
		return input, err
	}
	input.Slug = normalizeSlug(input.Slug)
	if !slugPattern.MatchString(input.Slug) {
		return input, invalidRequest("slug must be 3-64 lowercase letters, digits, or dashes")
	}
	if input.Kind == model.CodeyMarketKindPlugin && !pluginIdPattern.MatchString(input.RuntimeKey) {
		return input, invalidRequest("plugins must declare runtimeKey (the package codey.id)")
	}
	if (input.RuntimeKey != "" && input.Kind == model.CodeyMarketKindSkill && !validSkillName(input.RuntimeKey)) || (input.RuntimeKey != "" && input.Kind == model.CodeyMarketKindMCP && !mcpNamePattern.MatchString(input.RuntimeKey)) {
		return input, invalidRequest("runtimeKey is malformed")
	}
	if err := validateLocalized("displayName", input.DisplayName, true, 128); err != nil {
		return input, err
	}
	if err := validateLocalized("summary", input.Summary, true, maxSummaryLen); err != nil {
		return input, err
	}
	if err := validateLocalized("publisher", input.Publisher, true, 256); err != nil {
		return input, err
	}
	if err := validateLocalized("description", input.Description, false, maxTextLen); err != nil {
		return input, err
	}
	input.Category = strings.ToLower(strings.TrimSpace(input.Category))
	if !categoryPattern.MatchString(input.Category) {
		return input, invalidRequest("category must be a lowercase key")
	}
	if !iconPattern.MatchString(input.Icon) {
		return input, invalidRequest("icon must be an icon identifier, not a URL")
	}
	if input.Rank < 0 || input.Rank > 1_000_000 {
		return input, invalidRequest("rank must be between 0 and 1000000")
	}
	if err := validateTags(input.Tags); err != nil {
		return input, err
	}
	return input, nil
}

// CreateExtension registers a new stable identity.
func (s *Service) CreateExtension(actor Actor, input ExtensionInput) (ExtensionView, *MarketError) {
	var merr *MarketError
	input, merr = normalizeExtensionInput(input)
	if merr != nil {
		return ExtensionView{}, merr
	}
	now := Now().Unix()
	extensionId := model.NewCodeyExtensionID()
	ext := model.CodeyMarketExtension{
		ExtensionId:  extensionId,
		Kind:         input.Kind,
		Slug:         input.Slug,
		Distribution: model.CodeyMarketDistributionMarket,
		Status:       model.CodeyMarketExtensionStatusDraft,
		DisplayName:  localizedJSON(input.DisplayName),
		Summary:      localizedJSON(input.Summary),
		Publisher:    localizedJSON(input.Publisher),
		Description:  localizedJSON(input.Description),
		Category:     input.Category,
		Icon:         input.Icon,
		Tags:         tagsJSON(input.Tags), Screenshots: tagsJSON(input.Screenshots),
		Rank:            input.Rank,
		Featured:        input.Featured,
		CreatedBy:       actor.UserId,
		CreatedAt:       now,
		UpdatedAt:       now,
		EditRevision:    1,
		ContentRevision: 1,
	}
	if input.RuntimeKey != "" {
		ext.RuntimeKey = &input.RuntimeKey
	}
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := validateScreenshots(tx, input.Screenshots); err != nil {
			return err
		}
		var slugCount int64
		if err := tx.Model(&model.CodeyMarketExtension{}).Where("slug = ?", input.Slug).Count(&slugCount).Error; err != nil {
			return err
		}
		if slugCount > 0 {
			return newError(ErrCodeIdentityConflict, "slug is already in use")
		}
		if input.RuntimeKey != "" {
			var keyCount int64
			if err := tx.Model(&model.CodeyMarketExtension{}).Where("kind = ? AND runtime_key = ?", input.Kind, input.RuntimeKey).Count(&keyCount).Error; err != nil {
				return err
			}
			if keyCount > 0 {
				return newError(ErrCodeIdentityConflict, "runtimeKey is already registered for this kind")
			}
		}
		if err := tx.Create(&ext).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "extension.create", ActorUserId: actor.UserId, ExtensionId: extensionId,
			RequestHash: requestHash("extension.create", input), Result: "success", CreatedAt: now,
		})
	})
	if err != nil {
		var marketErr *MarketError
		if errors.As(err, &marketErr) {
			return ExtensionView{}, marketErr
		}
		if isUniqueViolation(err) {
			return ExtensionView{}, newError(ErrCodeIdentityConflict, "slug or runtimeKey is already in use")
		}
		return ExtensionView{}, wrapError(ErrCodeMarketOffline, "failed to create extension", err)
	}
	return extensionView(ext, nil), nil
}

func tagsJSON(tags []string) string {
	if len(tags) == 0 {
		return "[]"
	}
	data, _ := common.Marshal(tags)
	return string(data)
}

func applyExtensionPatch(tx *gorm.DB, ext *model.CodeyMarketExtension, input ExtensionPatch) error {
	if input.DisplayName != nil {
		if err := validateLocalized("displayName", *input.DisplayName, true, 128); err != nil {
			return err
		}
		ext.DisplayName = localizedJSON(*input.DisplayName)
	}
	if input.Summary != nil {
		if err := validateLocalized("summary", *input.Summary, true, maxSummaryLen); err != nil {
			return err
		}
		ext.Summary = localizedJSON(*input.Summary)
	}
	if input.Publisher != nil {
		if err := validateLocalized("publisher", *input.Publisher, true, 256); err != nil {
			return err
		}
		ext.Publisher = localizedJSON(*input.Publisher)
	}
	if input.Description != nil {
		if err := validateLocalized("description", *input.Description, false, maxTextLen); err != nil {
			return err
		}
		ext.Description = localizedJSON(*input.Description)
	}
	if input.Category != nil {
		category := strings.ToLower(strings.TrimSpace(*input.Category))
		if !categoryPattern.MatchString(category) {
			return invalidRequest("category must be a lowercase key")
		}
		ext.Category = category
	}
	if input.Icon != nil {
		if !iconPattern.MatchString(*input.Icon) {
			return invalidRequest("icon must be an icon identifier, not a URL")
		}
		ext.Icon = *input.Icon
	}
	if input.Tags != nil {
		if err := validateTags(*input.Tags); err != nil {
			return err
		}
		ext.Tags = tagsJSON(*input.Tags)
	}
	if input.Screenshots != nil {
		if err := validateScreenshots(tx, *input.Screenshots); err != nil {
			return err
		}
		data, _ := common.Marshal(*input.Screenshots)
		ext.Screenshots = string(data)
	}
	if input.Rank != nil {
		if *input.Rank < 0 || *input.Rank > 1_000_000 {
			return invalidRequest("rank must be between 0 and 1000000")
		}
		ext.Rank = *input.Rank
	}
	if input.Featured != nil {
		ext.Featured = *input.Featured
	}
	return nil
}

// PatchExtension edits metadata immediately. Draft-only rows save in place;
// extensions that have been published also advance the signed catalog so the
// website reflects the change at once.
func (s *Service) PatchExtension(actor Actor, extensionId string, input ExtensionPatch) (ExtensionView, *MarketError) {
	current, merr := loadExtension(extensionId)
	if merr != nil {
		return ExtensionView{}, merr
	}
	if current.Status != model.CodeyMarketExtensionStatusDraft || current.PublishedMeta != "" || current.PublishedReleaseId != "" {
		return s.patchPublishedExtension(actor, extensionId, input)
	}
	var ext model.CodeyMarketExtension
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := loadExtensionForUpdate(tx, extensionId, &ext); err != nil {
			return err
		}
		if ext.EditRevision != input.ExpectedRevision {
			return revisionConflict("extension was modified by someone else; reload and retry")
		}
		if err := applyExtensionPatch(tx, &ext, input); err != nil {
			return err
		}
		ext.EditRevision++
		ext.ContentRevision++
		ext.UpdatedAt = Now().Unix()
		if err := tx.Save(&ext).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "extension.edit", ActorUserId: actor.UserId, ExtensionId: extensionId,
			BeforeRevision: input.ExpectedRevision, AfterRevision: ext.EditRevision,
			RequestHash: requestHash("extension.edit", input), Result: "success", CreatedAt: ext.UpdatedAt,
		})
	})
	if err != nil {
		return ExtensionView{}, asMarketOrOffline(err, "failed to update extension")
	}
	return extensionView(ext, nil), nil
}

func (s *Service) patchPublishedExtension(actor Actor, extensionId string, input ExtensionPatch) (ExtensionView, *MarketError) {
	c, merr := s.beginChange(actor, "extension.edit", "", requestHash("extension.edit", input))
	if merr != nil {
		return ExtensionView{}, merr
	}
	ext, merr := loadExtension(extensionId)
	if merr != nil {
		return ExtensionView{}, merr
	}
	if ext.EditRevision != input.ExpectedRevision {
		return ExtensionView{}, revisionConflict("extension was modified by someone else; reload and retry")
	}
	if err := applyExtensionPatch(model.DB, &ext, input); err != nil {
		return ExtensionView{}, asMarketOrOffline(err, "failed to update extension")
	}
	ext.EditRevision++
	ext.ContentRevision++
	ext.UpdatedAt = c.action.CreatedAt
	ext.PublishedMeta = publishedMetaJSON(ext)
	c.extensions = []model.CodeyMarketExtension{ext}
	c.action.ExtensionId = extensionId
	view := extensionView(ext, nil)
	if err := s.advanceCatalog(c, view); err != nil {
		return ExtensionView{}, err
	}
	return view, nil
}

func loadExtensionForUpdate(tx *gorm.DB, extensionId string, ext *model.CodeyMarketExtension) error {
	err := model.LockForUpdate(tx).Where("extension_id = ?", extensionId).First(ext).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return notFound("extension not found")
	}
	return err
}

func asMarketOrOffline(err error, message string) *MarketError {
	var marketErr *MarketError
	if errors.As(err, &marketErr) {
		return marketErr
	}
	return wrapError(ErrCodeMarketOffline, message, err)
}

// isUniqueViolation recognizes duplicate-key errors across the three
// supported engines without depending on driver-specific types.
func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}
	text := strings.ToLower(err.Error())
	return strings.Contains(text, "unique") || strings.Contains(text, "duplicate") || strings.Contains(text, "1062")
}

// ---------- releases ----------

func payloadExt(kind string) string {
	switch kind {
	case model.CodeyMarketKindSkill:
		return "zip"
	case model.CodeyMarketKindPlugin:
		return "tgz"
	}
	return "json"
}

func payloadFormatFor(kind string) string {
	switch kind {
	case model.CodeyMarketKindSkill:
		return model.CodeyMarketPayloadSkillZip
	case model.CodeyMarketKindPlugin:
		return model.CodeyMarketPayloadPluginTGZ
	}
	return model.CodeyMarketPayloadMCPJSON
}

// CreateRelease opens a new version line. Versions are strict semver and
// unique per extension; a published version can never be reused.
func (s *Service) CreateRelease(actor Actor, extensionId string, input ReleaseInput) (ReleaseView, *MarketError) {
	if len(input.Version) > 32 || !validSemver(input.Version) {
		return ReleaseView{}, invalidRequest("version must be strict semver (MAJOR.MINOR.PATCH)")
	}
	if len(input.MinCodeYVersion) > 24 || !semverLooseCheck.MatchString(input.MinCodeYVersion) {
		return ReleaseView{}, invalidRequest("minCodeYVersion must be MAJOR.MINOR.PATCH")
	}
	if err := validateTargets(input.Targets); err != nil {
		return ReleaseView{}, err
	}
	if err := validateLocalized("changelog", input.Changelog, false, maxTextLen); err != nil {
		return ReleaseView{}, err
	}
	now := Now().Unix()
	var ext model.CodeyMarketExtension
	release := model.CodeyMarketRelease{
		ReleaseId:       model.NewCodeyReleaseID(),
		ExtensionId:     extensionId,
		Version:         input.Version,
		Status:          model.CodeyMarketReleaseStatusDraft,
		MinCodeYVersion: input.MinCodeYVersion,
		Changelog:       localizedJSON(input.Changelog),
		CreatedBy:       actor.UserId,
		CreatedAt:       now,
		UpdatedAt:       now,
		EditRevision:    1,
	}
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := model.LockForUpdate(tx).Where("extension_id = ?", extensionId).First(&ext).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return notFound("extension not found")
			}
			return err
		}
		if ext.Distribution != model.CodeyMarketDistributionMarket {
			return invalidRequest("bundled extensions only accept controlled imports")
		}
		var count int64
		if err := tx.Model(&model.CodeyMarketRelease{}).Where("extension_id = ? AND version = ?", extensionId, input.Version).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return newError(ErrCodeIdentityConflict, "this version already exists for the extension")
		}
		release.Targets = targetsJSON(input.Targets)
		if err := tx.Create(&release).Error; err != nil {
			return err
		}
		ext.EditRevision++
		ext.UpdatedAt = now
		if err := tx.Save(&ext).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "release.create", ActorUserId: actor.UserId, ExtensionId: extensionId, ReleaseId: release.ReleaseId,
			RequestHash: requestHash("release.create", input), Result: "success", CreatedAt: now,
		})
	})
	if err != nil {
		return ReleaseView{}, asMarketOrOffline(err, "failed to create release")
	}
	return releaseView(release), nil
}

func targetsJSON(targets []string) string {
	data, _ := common.Marshal(targets)
	return string(data)
}

// GetRelease returns one release.
func (s *Service) GetRelease(releaseId string) (ReleaseView, *MarketError) {
	release, err := loadRelease(releaseId)
	if err != nil {
		return ReleaseView{}, asMarketOrOffline(err, "failed to load release")
	}
	return releaseView(release), nil
}

func loadRelease(releaseId string) (model.CodeyMarketRelease, error) {
	var release model.CodeyMarketRelease
	err := model.DB.Where("release_id = ?", releaseId).First(&release).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return release, notFound("release not found")
	}
	return release, err
}

// asciiFold trims and ASCII-case-folds a search term, per contract.
func asciiFold(v string) string {
	v = strings.TrimSpace(v)
	return strings.Map(func(r rune) rune {
		if r >= 'A' && r <= 'Z' {
			return r + 32
		}
		return r
	}, v)
}

func validateScreenshots(tx *gorm.DB, ids []string) error {
	if len(ids) == 0 {
		return nil
	}
	if len(ids) > 16 {
		return invalidRequest("too many screenshots")
	}
	var count int64
	if err := tx.Model(&model.CodeyMarketAsset{}).Where("asset_id IN ? AND purpose = ? AND status = ?", ids, model.CodeyMarketAssetPurposeMedia, model.CodeyMarketAssetStatusImmutable).Count(&count).Error; err != nil {
		return err
	}
	if count != int64(len(ids)) {
		return invalidRequest("screenshots must name distinct uploaded media assets")
	}
	return nil
}
