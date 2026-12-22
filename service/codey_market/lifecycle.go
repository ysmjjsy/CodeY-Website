package codey_market

import (
	"errors"
	"io"
	"os"
	"slices"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/objectstore"
	"gorm.io/gorm"
)

// Catalog-changing operations: publish, unlist, relist, curation, revoke,
// bundled import. Each builds its candidate snapshot through advanceCatalog
// so concurrent publishers serialize on the head row, and each writes a
// ledger row in the same transaction as the state change.

// buildManifest renders the immutable manifest JSON for a release. The
// payload facts were extracted at validation time.
func buildManifest(ext model.CodeyMarketExtension, release model.CodeyMarketRelease, publishedAt int64) ([]byte, string, error) {
	manifest := Manifest{
		SchemaVersion:   1,
		ExtensionId:     ext.ExtensionId,
		Kind:            ext.Kind,
		Slug:            ext.Slug,
		ReleaseId:       release.ReleaseId,
		Version:         release.Version,
		Distribution:    model.CodeyMarketDistributionMarket,
		MinCodeYVersion: release.MinCodeYVersion,
		Targets:         release.GetTargets(),
		PublishedAt:     rfc3339Unix(publishedAt),
		Payload:         payloadForRelease(release),
	}
	data, err := common.Marshal(manifest)
	if err != nil {
		return nil, "", err
	}
	return data, sha256Hex(data), nil
}

func matchesApprovalBinding(r model.CodeyMarketRelease, e model.CodeyMarketExtension) bool {
	return r.ApprovedSha256 != "" && r.ApprovedSha256 == r.PayloadSha256 && r.ApprovedBy != 0 && r.ApprovedMetaRev == e.ContentRevision
}

func publishedMetaJSON(e model.CodeyMarketExtension) string {
	data, _ := common.Marshal(extensionMeta{DisplayName: decodeLocalized(e.DisplayName), Summary: decodeLocalized(e.Summary), Publisher: decodeLocalized(e.Publisher), Description: decodeLocalized(e.Description), Screenshots: e.GetScreenshots(), Category: e.Category, Icon: e.Icon, Tags: e.GetTags(), UpdatedAt: e.UpdatedAt})
	return string(data)
}

func loadExtension(id string) (model.CodeyMarketExtension, *MarketError) {
	var e model.CodeyMarketExtension
	err := model.DB.Where("extension_id = ?", id).First(&e).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return e, notFound("extension not found")
	}
	if err != nil {
		return e, marketOffline()
	}
	return e, nil
}

// Verify the full staged stream before creating an immutable release. Use a
// bounded spool so a 50 MiB plugin never needs a matching heap allocation.
func (s *Service) promote(r model.CodeyMarketRelease, kind, key string) error {
	if r.PayloadSizeBytes < 1 || r.PayloadSizeBytes > payloadLimitForKind(kind) || r.StagingObjectKey != s.stagedKey(r.StagingUploadId) {
		return newError(ErrCodeIntegrityMismatch, "invalid staging reference")
	}
	ctx, cancel := contextWithTimeout()
	defer cancel()
	body, err := s.Store.Get(ctx, r.StagingObjectKey)
	if err != nil {
		if errors.Is(err, objectstore.ErrObjectNotFound) {
			return newError(ErrCodeIntegrityMismatch, "staging object is missing")
		}
		return err
	}
	defer body.Close()
	spool, err := os.CreateTemp("", "codey-release-*")
	if err != nil {
		return err
	}
	defer os.Remove(spool.Name())
	defer spool.Close()
	if err := verifyStream(body, spool, r.PayloadSizeBytes, r.ApprovedSha256); err != nil {
		return err
	}
	if _, err := spool.Seek(0, io.SeekStart); err != nil {
		return err
	}
	return s.storeImmutable(ctx, key, spool, "application/octet-stream", r.PayloadSizeBytes, r.ApprovedSha256)
}

func (s *Service) PublishRelease(actor Actor, id string, input PublishInput, key string) (ReleaseView, *MarketError) {
	var result ReleaseView
	hash := requestHash("release.publish", actor.UserId, id, input)
	if found, err := resolveIdempotent(key, hash, &result); found || err != nil {
		return result, err
	}
	c, merr := s.beginChange(actor, "release.publish", key, hash)
	if merr != nil {
		return result, merr
	}
	r, err := loadRelease(id)
	if err != nil {
		return result, asMarketOrOffline(err, "failed to load release")
	}
	e, merr := loadExtension(r.ExtensionId)
	if merr != nil {
		return result, merr
	}
	if r.Status == model.CodeyMarketReleaseStatusRevoked {
		return result, newError(ErrCodeReleaseRevoked, "release is revoked")
	}
	if r.Status == model.CodeyMarketReleaseStatusPublished {
		if found, merr := resolveIdempotent(key, hash, &result); found || merr != nil {
			return result, merr
		}
		return result, revisionConflict("release already published")
	}
	if r.Status != model.CodeyMarketReleaseStatusApproved || !matchesApprovalBinding(r, e) {
		return result, newError(ErrCodeReviewStale, "release requires current approval")
	}
	if input.ExpectedRevision != nil && *input.ExpectedRevision != r.EditRevision {
		return result, revisionConflict("release was modified")
	}
	if e.Distribution != model.CodeyMarketDistributionMarket {
		return result, invalidRequest("bundled extensions cannot be published here")
	}
	r.ReleaseObjectKey = s.releaseKey(e.Kind, e.ExtensionId, id, r.PayloadSha256, payloadExt(e.Kind))
	if err := s.promote(r, e.Kind, r.ReleaseObjectKey); err != nil {
		s.setFailure("release-verify")
		return result, asMarketOrOffline(err, "failed to promote release")
	}
	now := Now().Unix()
	raw, digest, err := buildManifest(e, r, now)
	if err != nil {
		return result, marketOffline()
	}
	r.ManifestBytes, r.ManifestSha256 = string(raw), digest
	r.PublishedAt, r.UpdatedAt, r.CatalogRevision = now, now, c.action.AfterRevision
	r.EditRevision++
	r.Status = model.CodeyMarketReleaseStatusPublished
	if e.Status != model.CodeyMarketExtensionStatusListed {
		e.Status = model.CodeyMarketExtensionStatusListed
	}
	if e.PublishedReleaseId != "" {
		existing, err := loadRelease(e.PublishedReleaseId)
		if err != nil {
			return result, marketOffline()
		}
		if compareSemver(existing.Version, r.Version) < 0 {
			e.PublishedReleaseId = id
		}
	} else {
		e.PublishedReleaseId = id
	}
	e.EditRevision++
	e.UpdatedAt = now
	e.PublishedMeta = publishedMetaJSON(e)
	c.extensions = []model.CodeyMarketExtension{e}
	c.releases = []model.CodeyMarketRelease{r}
	c.asset = &model.CodeyMarketAsset{AssetId: model.NewCodeyAssetID(), ObjectKey: r.ReleaseObjectKey, Purpose: model.CodeyMarketAssetPurposePayload, ContentType: "application/octet-stream", Sha256: r.PayloadSha256, SizeBytes: r.PayloadSizeBytes, Status: model.CodeyMarketAssetStatusImmutable, CreatedBy: actor.UserId, CreatedAt: now, ReferencedAt: now}
	c.action.ExtensionId, c.action.ReleaseId = e.ExtensionId, id
	return s.commitRelease(c, r)
}

func (s *Service) commitRelease(c *catalogChange, r model.CodeyMarketRelease) (ReleaseView, *MarketError) {
	result := releaseView(r)
	if err := s.advanceCatalog(c, result); err != nil {
		var replay ReleaseView
		if found, replayErr := resolveIdempotent(*c.action.IdempotencyKey, c.action.RequestHash, &replay); found || replayErr != nil {
			return replay, replayErr
		}
		return ReleaseView{}, err
	}
	return result, nil
}

func (s *Service) SetListed(actor Actor, id string, expected int64, listed bool) (ExtensionView, *MarketError) {
	target, action := model.CodeyMarketExtensionStatusUnlisted, "extension.unlist"
	if listed {
		target, action = model.CodeyMarketExtensionStatusListed, "extension.relist"
	}
	c, err := s.beginChange(actor, action, "", requestHash(action, id, expected))
	if err != nil {
		return ExtensionView{}, err
	}
	e, err := loadExtension(id)
	if err != nil {
		return ExtensionView{}, err
	}
	if expected != e.EditRevision {
		return ExtensionView{}, revisionConflict("extension was modified")
	}
	if e.Status == model.CodeyMarketExtensionStatusDraft || (listed && e.PublishedReleaseId == "") {
		return ExtensionView{}, newError(ErrCodeReleaseUnavailable, "extension has no distributable release")
	}
	if e.Status == target {
		return extensionView(e, nil), nil
	}
	e.Status = target
	e.EditRevision++
	e.UpdatedAt = Now().Unix()
	c.action.ExtensionId = id
	c.extensions = []model.CodeyMarketExtension{e}
	view := extensionView(e, nil)
	return view, s.advanceCatalog(c, view)
}

func (s *Service) UpdateCuration(actor Actor, input CurationInput, key string) (map[string]any, *MarketError) {
	hash := requestHash("curation.update", actor.UserId, input)
	var result map[string]any
	if found, err := resolveIdempotent(key, hash, &result); found || err != nil {
		return result, err
	}
	c, err := s.beginChange(actor, "curation.update", key, hash)
	if err != nil {
		return nil, err
	}
	if c.head.CatalogRevision != input.ExpectedRevision {
		return nil, revisionConflictData("catalog revision changed", revisionString(c.head.CatalogRevision))
	}
	if len(input.Items) == 0 || len(input.Items) > 2000 {
		return nil, invalidRequest("curation requires 1 to 2000 entries")
	}
	seen := map[string]bool{}
	for _, item := range input.Items {
		if seen[item.ExtensionId] || item.ExtensionId == "" {
			return nil, invalidRequest("curation requires distinct extension ids")
		}
		seen[item.ExtensionId] = true
		e, err := loadExtension(item.ExtensionId)
		if err != nil {
			return nil, err
		}
		if item.Rank != nil {
			e.Rank = *item.Rank
		}
		if item.Featured != nil {
			e.Featured = *item.Featured
		}
		if item.Category != "" {
			if !categoryPattern.MatchString(item.Category) {
				return nil, invalidRequest("invalid category")
			}
			e.Category = item.Category
		}
		e.EditRevision++
		e.UpdatedAt = c.action.CreatedAt
		if e.PublishedMeta != "" {
			var meta extensionMeta
			if common.UnmarshalJsonStr(e.PublishedMeta, &meta) != nil {
				return nil, marketOffline()
			}
			if item.Category != "" {
				meta.Category = item.Category
			}
			meta.UpdatedAt = e.UpdatedAt
			data, _ := common.Marshal(meta)
			e.PublishedMeta = string(data)
		}
		c.extensions = append(c.extensions, e)
	}
	result = map[string]any{"catalogRevision": revisionString(c.action.AfterRevision), "updated": len(input.Items)}
	if err := s.advanceCatalog(c, result); err != nil {
		var replay map[string]any
		if found, replayErr := resolveIdempotent(key, hash, &replay); found || replayErr != nil {
			return replay, replayErr
		}
		return nil, err
	}
	return result, nil
}

func (s *Service) RevokeRelease(actor Actor, id string, input RevokeInput, key string) (ReleaseView, *MarketError) {
	var result ReleaseView
	if !slices.Contains(reasonCodes, input.ReasonCode) || strings.TrimSpace(input.Reason) == "" {
		return result, invalidRequest("revocation requires a valid reasonCode and reason")
	}
	hash := requestHash("release.revoke", actor.UserId, id, input)
	if found, err := resolveIdempotent(key, hash, &result); found || err != nil {
		return result, err
	}
	c, merr := s.beginChange(actor, "release.revoke", key, hash)
	if merr != nil {
		return result, merr
	}
	r, err := loadRelease(id)
	if err != nil {
		return result, asMarketOrOffline(err, "failed to load release")
	}
	if r.Status == model.CodeyMarketReleaseStatusRevoked {
		if found, merr := resolveIdempotent(key, hash, &result); found || merr != nil {
			return result, merr
		}
		return result, newError(ErrCodeReleaseRevoked, "release already revoked")
	}
	if r.EditRevision != input.ExpectedRevision {
		return result, revisionConflict("release was modified")
	}
	if !distributableRelease(r) {
		return result, invalidRequest("only published releases can be revoked")
	}
	e, merr := loadExtension(r.ExtensionId)
	if merr != nil {
		return result, merr
	}
	if e.Distribution != model.CodeyMarketDistributionMarket {
		return result, invalidRequest("unlist bundled extensions instead")
	}
	r.Status = model.CodeyMarketReleaseStatusRevoked
	r.RevokedAt = c.action.CreatedAt
	r.UpdatedAt = r.RevokedAt
	r.RevokeReason = truncate(strings.TrimSpace(input.Reason), 1024)
	r.RevokeReasonCode = input.ReasonCode
	r.EditRevision++
	r.CatalogRevision = c.action.AfterRevision
	if e.PublishedReleaseId == id {
		var others []model.CodeyMarketRelease
		if err := model.DB.Where("extension_id = ? AND status = ? AND revoked_at = 0 AND release_id <> ?", r.ExtensionId, model.CodeyMarketReleaseStatusPublished, id).Find(&others).Error; err != nil {
			return result, marketOffline()
		}
		e.PublishedReleaseId = ""
		best := ""
		for _, other := range others {
			if best == "" || compareSemver(other.Version, best) > 0 {
				best = other.Version
				e.PublishedReleaseId = other.ReleaseId
			}
		}
		// Revoking the last live release stops distribution; publishing a new
		// release later re-lists the extension.
		if e.PublishedReleaseId == "" && e.Status == model.CodeyMarketExtensionStatusListed {
			e.Status = model.CodeyMarketExtensionStatusUnlisted
		}
	}
	e.EditRevision++
	e.UpdatedAt = r.RevokedAt
	c.extensions = []model.CodeyMarketExtension{e}
	c.releases = []model.CodeyMarketRelease{r}
	c.action.ExtensionId, c.action.ReleaseId, c.action.Reason = e.ExtensionId, id, r.RevokeReason
	return s.commitRelease(c, r)
}

type BundledEntry struct {
	ExtensionInput
	ReleaseInput
	ExtensionId string `json:"extensionId"`
	PluginId    string `json:"pluginId"`
	Rank        int    `json:"rank"`
	Featured    bool   `json:"featured"`
}
type BundledImport struct {
	Entries []BundledEntry `json:"entries"`
}

func (s *Service) ImportBundled(actor Actor, input BundledImport) (map[string]any, *MarketError) {
	if len(input.Entries) == 0 || len(input.Entries) > 2000 {
		return nil, invalidRequest("invalid bundled catalog size")
	}
	c, merr := s.beginChange(actor, "catalog.import_bundled", "", requestHash("catalog.import_bundled", input))
	if merr != nil {
		return nil, merr
	}
	created, updated, unchanged := 0, 0, 0
	seen := map[string]bool{}
	now := c.action.CreatedAt
	for _, entry := range input.Entries {
		if entry.RuntimeKey == "" {
			entry.RuntimeKey = entry.PluginId
		}
		if entry.ExtensionId == "" {
			entry.ExtensionId = entry.RuntimeKey
		}
		if entry.Kind != "plugin" || !pluginIdPattern.MatchString(entry.RuntimeKey) || (entry.PluginId != "" && entry.PluginId != entry.RuntimeKey) || !pluginIdPattern.MatchString(entry.ExtensionId) || len(entry.ExtensionId) < 3 || seen[entry.RuntimeKey] {
			return nil, invalidRequest("invalid bundled plugin identity")
		}
		seen[entry.RuntimeKey] = true
		if !slugPattern.MatchString(entry.Slug) || !validSemver(entry.Version) || len(entry.Version) > 32 || !semverLooseCheck.MatchString(entry.MinCodeYVersion) || len(entry.MinCodeYVersion) > 24 || validateTargets(entry.Targets) != nil || !categoryPattern.MatchString(entry.Category) || !iconPattern.MatchString(entry.Icon) || validateTags(entry.Tags) != nil {
			return nil, invalidRequest("invalid bundled metadata")
		}
		for field, value := range map[string]LocalizedText{"displayName": entry.DisplayName, "summary": entry.Summary, "publisher": entry.Publisher} {
			if err := validateLocalized(field, value, true, maxTextLen); err != nil {
				return nil, err
			}
		}
		var e model.CodeyMarketExtension
		err := model.DB.Where("kind = ? AND runtime_key = ?", entry.Kind, entry.RuntimeKey).First(&e).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			var count int64
			if err := model.DB.Model(&e).Where("extension_id = ? OR slug = ?", entry.ExtensionId, entry.Slug).Count(&count).Error; err != nil {
				return nil, marketOffline()
			}
			if count != 0 {
				return nil, newError(ErrCodeIdentityConflict, "bundled identity already registered")
			}
			e = model.CodeyMarketExtension{ExtensionId: entry.ExtensionId, Kind: entry.Kind, RuntimeKey: &entry.RuntimeKey, Slug: entry.Slug, Distribution: model.CodeyMarketDistributionBundled, Status: model.CodeyMarketExtensionStatusListed, Category: entry.Category, Rank: entry.Rank, Featured: entry.Featured, CreatedAt: now, CreatedBy: actor.UserId}
			created++
		} else if err != nil {
			return nil, marketOffline()
		} else {
			if e.Distribution != model.CodeyMarketDistributionBundled || e.ExtensionId != entry.ExtensionId || e.Slug != entry.Slug {
				return nil, newError(ErrCodeIdentityConflict, "bundled plugin identity conflict")
			}
			var count int64
			if err := model.DB.Model(&model.CodeyMarketRelease{}).Where("extension_id = ? AND version = ?", e.ExtensionId, entry.Version).Count(&count).Error; err != nil {
				return nil, marketOffline()
			}
			if count != 0 {
				unchanged++
				continue
			}
			updated++
		}
		e.DisplayName = localizedJSON(entry.DisplayName)
		e.Summary = localizedJSON(entry.Summary)
		e.Publisher = localizedJSON(entry.Publisher)
		e.Description = localizedJSON(entry.Description)
		e.Tags = tagsJSON(entry.Tags)
		e.Icon = entry.Icon
		e.EditRevision++
		e.ContentRevision++
		e.UpdatedAt = now
		e.PublishedMeta = publishedMetaJSON(e)
		r := model.CodeyMarketRelease{ReleaseId: model.NewCodeyReleaseID(), ExtensionId: e.ExtensionId, Version: entry.Version, MinCodeYVersion: entry.MinCodeYVersion, Targets: targetsJSON(entry.Targets), Status: model.CodeyMarketReleaseStatusPublished, PublishedAt: now, CreatedAt: now, UpdatedAt: now, CreatedBy: actor.UserId, CatalogRevision: c.action.AfterRevision, EditRevision: 1}
		// The digest binds the imported metadata. No public download is offered.
		raw, _ := common.Marshal(entry)
		r.ManifestBytes = string(raw)
		r.ManifestSha256 = sha256Hex(raw)
		e.PublishedReleaseId = r.ReleaseId
		c.extensions = append(c.extensions, e)
		c.releases = append(c.releases, r)
	}
	result := map[string]any{"created": created, "updated": updated, "unchanged": unchanged, "catalogRevision": revisionString(c.head.CatalogRevision)}
	if created+updated == 0 {
		return result, nil
	}
	result["catalogRevision"] = revisionString(c.action.AfterRevision)
	return result, s.advanceCatalog(c, result)
}

// AuditEntry is one ledger row for the admin audit view.
type AuditEntry struct {
	Id             string `json:"id"`
	Actor          string `json:"actor"`
	ObjectType     string `json:"objectType"`
	ObjectId       string `json:"objectId"`
	Action         string `json:"action"`
	ActorUserId    int    `json:"actorUserId"`
	ExtensionId    string `json:"extensionId,omitempty"`
	ReleaseId      string `json:"releaseId,omitempty"`
	Reason         string `json:"reason,omitempty"`
	IdempotencyKey string `json:"idempotencyKey,omitempty"`
	BeforeRevision int64  `json:"fromRevision"`
	AfterRevision  int64  `json:"toRevision"`
	Result         string `json:"result"`
	CreatedAt      string `json:"createdAt"`
}

// ListAudit pages the action ledger, newest first.
func (s *Service) ListAudit(page, pageSize int) (map[string]any, *MarketError) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	var total int64
	if err := model.DB.Model(&model.CodeyMarketAction{}).Count(&total).Error; err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "failed to count audit rows", err)
	}
	rows := make([]model.CodeyMarketAction, 0)
	if err := model.DB.Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&rows).Error; err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "failed to list audit rows", err)
	}
	items := make([]AuditEntry, 0, len(rows))
	for _, row := range rows {
		item := AuditEntry{
			Id: strconv.Itoa(row.Id), Actor: strconv.Itoa(row.ActorUserId), ObjectType: "catalog", ObjectId: revisionString(row.AfterRevision), Action: row.Action, ActorUserId: row.ActorUserId, ExtensionId: row.ExtensionId,
			ReleaseId: row.ReleaseId, Reason: row.Reason, BeforeRevision: row.BeforeRevision,
			AfterRevision: row.AfterRevision, Result: row.Result, CreatedAt: rfc3339Unix(row.CreatedAt),
		}
		if row.ReleaseId != "" {
			item.ObjectType = "release"
			item.ObjectId = row.ReleaseId
		} else if row.ExtensionId != "" {
			item.ObjectType = "extension"
			item.ObjectId = row.ExtensionId
		}
		if row.IdempotencyKey != nil {
			item.IdempotencyKey = *row.IdempotencyKey
		}
		items = append(items, item)
	}
	return map[string]any{"items": items, "total": total, "page": page, "pageSize": pageSize}, nil
}
