package codey_market

import (
	"cmp"
	"context"
	"encoding/base64"
	"slices"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/model"
	"gorm.io/gorm"
)

// Public reads. Every response derives from one snapshot revision resolved
// through the head pointer; unknown or mismatched revisions fail with a
// revision-conflict carrying the current revision so clients restart from
// page one. Draft and unlisted data never appears here.

const (
	publicSortFeatured = "featured"
	publicSortNewest   = "newest"
	publicSortUpdated  = "updated"
)

// PublicListItem is the list projection of one snapshot entry.
type PublicListItem struct {
	ExtensionId     string          `json:"extensionId"`
	Kind            string          `json:"kind"`
	Slug            string          `json:"slug"`
	Distribution    string          `json:"distribution"`
	DisplayName     LocalizedText   `json:"displayName"`
	Summary         LocalizedText   `json:"summary"`
	Publisher       LocalizedText   `json:"publisher"`
	Category        string          `json:"category"`
	Icon            string          `json:"icon"`
	Rank            int             `json:"rank"`
	Featured        bool            `json:"featured"`
	Tags            []string        `json:"tags"`
	LatestVersion   string          `json:"latestVersion"`
	PublishedAt     string          `json:"publishedAt"`
	UpdatedAt       string          `json:"updatedAt"`
	Targets         []string        `json:"targets"`
	MinCodeYVersion string          `json:"minCodeYVersion"`
	LatestRelease   SnapshotRelease `json:"latestRelease"`
}

// PublicDetail is the detail projection; description and screenshots come
// from the metadata published with the current revision.
type PublicDetail struct {
	ExtensionId   string        `json:"extensionId"`
	Kind          string        `json:"kind"`
	Slug          string        `json:"slug"`
	Distribution  string        `json:"distribution"`
	DisplayName   LocalizedText `json:"displayName"`
	Summary       LocalizedText `json:"summary"`
	Publisher     LocalizedText `json:"publisher"`
	Description   LocalizedText `json:"description"`
	Category      string        `json:"category"`
	Icon          string        `json:"icon"`
	Rank          int           `json:"rank"`
	Featured      bool          `json:"featured"`
	Tags          []string      `json:"tags"`
	Screenshots   []string      `json:"screenshots"`
	LatestVersion string        `json:"latestVersion"`
	PublishedAt   string        `json:"publishedAt"`
	UpdatedAt     string        `json:"updatedAt"`
}

// SearchExtensions applies the contract filter/search/sort semantics to the
// current snapshot. revision is the client's view: when non-empty it must
// name the current revision or the call fails with revision-conflict.
func (s *Service) SearchExtensions(kind, query, category, sort string, page, pageSize int, revision string) (map[string]any, *MarketError) {
	cached, err := s.LoadSnapshot()
	if err != nil {
		return nil, err
	}
	current := revisionString(cached.revision)
	if revision != "" && revision != current {
		return nil, revisionConflictData("catalog revision changed; reload from the first page", current)
	}
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}
	needle := asciiFold(query)
	metas := cached.details
	matched := make([]SnapshotEntry, 0, len(cached.snapshot.Entries))
	for _, entry := range cached.snapshot.Entries {
		if kind != "" && entry.Kind != kind {
			continue
		}
		if category != "" && entry.Category != category {
			continue
		}
		if needle != "" && !entryMatchesSearch(entry, needle) {
			continue
		}
		matched = append(matched, entry)
	}
	switch sort {
	case publicSortNewest:
		slices.SortFunc(matched, func(a, b SnapshotEntry) int {
			return cmp.Or(cmp.Compare(b.latestPublishedAt(), a.latestPublishedAt()), cmp.Compare(a.ExtensionId, b.ExtensionId))
		})
	case publicSortUpdated:
		slices.SortFunc(matched, func(a, b SnapshotEntry) int {
			return cmp.Or(cmp.Compare(metas[b.ExtensionId].UpdatedAt, metas[a.ExtensionId].UpdatedAt), cmp.Compare(a.ExtensionId, b.ExtensionId))
		})
	default:
		// Entries already carry the contract default order.
	}
	total := len(matched)
	start := min(min(page-1, total)*pageSize, total)
	end := min(start+pageSize, total)
	items := make([]PublicListItem, 0, end-start)
	for _, entry := range matched[start:end] {
		items = append(items, listItemFor(entry, metas[entry.ExtensionId]))
	}
	return map[string]any{
		"catalogRevision": current,
		"total":           total,
		"page":            page,
		"pageSize":        pageSize,
		"items":           items,
	}, nil
}

func entryMatchesSearch(e SnapshotEntry, needle string) bool {
	fields := append([]string{e.ExtensionId, e.Slug, e.Category}, e.Tags...)
	for _, text := range []LocalizedText{e.DisplayName, e.Summary, e.Publisher} {
		for _, value := range text {
			fields = append(fields, value)
		}
	}
	for _, field := range fields {
		if strings.Contains(asciiFold(field), needle) {
			return true
		}
	}
	return false
}

func listItemFor(entry SnapshotEntry, meta extensionMeta) PublicListItem {
	item := PublicListItem{
		ExtensionId:  entry.ExtensionId,
		Kind:         entry.Kind,
		Slug:         entry.Slug,
		Distribution: entry.Distribution,
		DisplayName:  entry.DisplayName,
		Summary:      entry.Summary,
		Publisher:    entry.Publisher,
		Category:     entry.Category,
		Icon:         entry.Icon,
		Rank:         entry.Rank,
		Featured:     entry.Featured,
		Tags:         entry.Tags,
		Targets:      []string{},
	}
	if item.Tags == nil {
		item.Tags = []string{}
	}
	if len(entry.Releases) > 0 {
		latest := entry.Releases[0]
		item.LatestRelease = latest
		item.LatestVersion = latest.Version
		item.PublishedAt = latest.PublishedAt
		item.UpdatedAt = latest.PublishedAt
		item.Targets = latest.Targets
		item.MinCodeYVersion = latest.MinCodeYVersion
	}
	if meta.UpdatedAt != 0 {
		item.UpdatedAt = rfc3339Unix(meta.UpdatedAt)
	}
	return item
}

// GetPublicExtension resolves slug against the current revision and joins
// the published metadata. Unlisted or unknown slugs are not-found.
func (s *Service) GetPublicExtension(slug string) (map[string]any, *MarketError) {
	cached, err := s.LoadSnapshot()
	if err != nil {
		return nil, err
	}
	var entry *SnapshotEntry
	for i := range cached.snapshot.Entries {
		if cached.snapshot.Entries[i].Slug == slug {
			entry = &cached.snapshot.Entries[i]
			break
		}
	}
	if entry == nil {
		return nil, notFound("extension not found")
	}
	meta := cached.details[entry.ExtensionId]
	detail := PublicDetail{
		ExtensionId:  entry.ExtensionId,
		Kind:         entry.Kind,
		Slug:         entry.Slug,
		Distribution: entry.Distribution,
		DisplayName:  entry.DisplayName,
		Summary:      entry.Summary,
		Publisher:    entry.Publisher,
		Description:  meta.Description,
		Category:     entry.Category,
		Icon:         entry.Icon,
		Rank:         entry.Rank,
		Featured:     entry.Featured,
		Tags:         entry.Tags,
		Screenshots:  meta.Screenshots,
	}
	if detail.Description == nil {
		detail.Description = LocalizedText{}
	}
	if detail.Tags == nil {
		detail.Tags = []string{}
	}
	if detail.Screenshots == nil {
		detail.Screenshots = []string{}
	}
	releases := make([]SnapshotRelease, 0, len(entry.Releases))
	releases = append(releases, entry.Releases...)
	if len(entry.Releases) > 0 {
		detail.LatestVersion = entry.Releases[0].Version
		detail.PublishedAt = entry.Releases[0].PublishedAt
		detail.UpdatedAt = entry.Releases[0].PublishedAt
	}
	if meta.UpdatedAt != 0 {
		detail.UpdatedAt = rfc3339Unix(meta.UpdatedAt)
	}
	return map[string]any{
		"catalogRevision": revisionString(cached.revision),
		"extension":       detail,
		"releases":        releases,
	}, nil
}

// GetPublicVersions lists the distributable releases for a slug.
func (s *Service) GetPublicVersions(slug string) (map[string]any, *MarketError) {
	cached, err := s.LoadSnapshot()
	if err != nil {
		return nil, err
	}
	for _, entry := range cached.snapshot.Entries {
		if entry.Slug != slug {
			continue
		}
		versions := make([]SnapshotRelease, 0, len(entry.Releases))
		versions = append(versions, entry.Releases...)
		return map[string]any{
			"catalogRevision": revisionString(cached.revision),
			"extensionId":     entry.ExtensionId,
			"slug":            entry.Slug,
			"versions":        versions,
		}, nil
	}
	return nil, notFound("extension not found")
}

// GetCatalogEnvelope returns the signed envelope data plus the strong ETag.
func (s *Service) GetCatalogEnvelope() (data map[string]any, etag string, mErr *MarketError) {
	cached, err := s.LoadSnapshot()
	if err != nil {
		return nil, "", err
	}
	data = map[string]any{
		"keyId":           cached.snapRow.KeyId,
		"payloadBase64":   base64.StdEncoding.EncodeToString(cached.payload),
		"signatureBase64": cached.snapRow.SignatureBase64,
	}
	return data, cached.etag, nil
}

// ResolveManifest returns raw manifest bytes for a release that is currently
// distributable. Revoked is 410; unlisted or missing is 404.
func (s *Service) ResolveManifest(releaseId string) (payload []byte, sha string, mErr *MarketError) {
	cached, err := s.LoadSnapshot()
	if err != nil {
		return nil, "", err
	}
	var entry *SnapshotEntry
	var snapshotRelease *SnapshotRelease
	for i := range cached.snapshot.Entries {
		for j := range cached.snapshot.Entries[i].Releases {
			if cached.snapshot.Entries[i].Releases[j].ReleaseId == releaseId {
				entry = &cached.snapshot.Entries[i]
				snapshotRelease = &cached.snapshot.Entries[i].Releases[j]
				break
			}
		}
	}
	if snapshotRelease == nil || entry == nil {
		return nil, "", s.releaseMissingError(releaseId)
	}
	if entry.Distribution == model.CodeyMarketDistributionBundled {
		return nil, "", newError(ErrCodeReleaseUnavailable, "bundled entries have no downloadable manifest")
	}
	var release model.CodeyMarketRelease
	if err := model.DB.Where("release_id = ?", releaseId).First(&release).Error; err != nil {
		return nil, "", s.releaseMissingError(releaseId)
	}
	if release.Status != model.CodeyMarketReleaseStatusPublished || release.RevokedAt != 0 {
		return nil, "", s.releaseMissingError(releaseId)
	}
	if sha256Hex([]byte(release.ManifestBytes)) != snapshotRelease.ManifestSha256 {
		return nil, "", newError(ErrCodeIntegrityMismatch, "manifest bytes do not match the snapshot digest")
	}
	return []byte(release.ManifestBytes), snapshotRelease.ManifestSha256, nil
}

func (s *Service) releaseMissingError(releaseId string) *MarketError {
	var release model.CodeyMarketRelease
	if err := model.DB.Where("release_id = ?", releaseId).First(&release).Error; err == nil {
		if release.Status == model.CodeyMarketReleaseStatusRevoked {
			m := newError(ErrCodeReleaseRevoked, "release has been revoked")
			m.Data = map[string]any{"releaseId": releaseId}
			return m
		}
	}
	m := newError(ErrCodeReleaseUnavailable, "release is not available")
	m.Data = map[string]any{"releaseId": releaseId}
	return m
}

// DownloadInfo is the presigned download result.
type DownloadInfo struct {
	URL       string `json:"url"`
	ExpiresAt string `json:"expiresAt"`
	Sha256    string `json:"sha256"`
	SizeBytes int64  `json:"sizeBytes"`
	Format    string `json:"format"`
}

// PresignDownload rechecks the live state then signs a short-lived GET URL
// against the external endpoint. Any state change between the snapshot and
// the DB read denies the URL.
func (s *Service) PresignDownload(uploadCtx context.Context, releaseId string) (DownloadInfo, *MarketError) {
	if err := s.ensureAvailable(); err != nil {
		return DownloadInfo{}, err
	}
	cached, err := s.LoadSnapshot()
	if err != nil {
		return DownloadInfo{}, err
	}
	var matched *SnapshotRelease
	var entry *SnapshotEntry
	for i := range cached.snapshot.Entries {
		for j := range cached.snapshot.Entries[i].Releases {
			if cached.snapshot.Entries[i].Releases[j].ReleaseId == releaseId {
				matched = &cached.snapshot.Entries[i].Releases[j]
				entry = &cached.snapshot.Entries[i]
				break
			}
		}
	}
	if matched == nil || entry == nil {
		return DownloadInfo{}, s.releaseMissingError(releaseId)
	}
	if entry.Distribution == model.CodeyMarketDistributionBundled || matched.Payload == nil {
		return DownloadInfo{}, newError(ErrCodeReleaseUnavailable, "bundled entries are distributed with the application")
	}
	var release model.CodeyMarketRelease
	if err := model.DB.Where("release_id = ?", releaseId).First(&release).Error; err != nil {
		return DownloadInfo{}, s.releaseMissingError(releaseId)
	}
	var ext model.CodeyMarketExtension
	if err := model.DB.Where("extension_id = ?", release.ExtensionId).First(&ext).Error; err != nil {
		return DownloadInfo{}, newError(ErrCodeReleaseUnavailable, "extension is unavailable")
	}
	if ext.Status != model.CodeyMarketExtensionStatusListed || release.Status != model.CodeyMarketReleaseStatusPublished || release.RevokedAt != 0 {
		return DownloadInfo{}, s.releaseMissingError(releaseId)
	}
	if release.ReleaseObjectKey != s.releaseKey(entry.Kind, entry.ExtensionId, releaseId, matched.Payload.Sha256, payloadExt(entry.Kind)) || release.PayloadSha256 != matched.Payload.Sha256 || ext.Distribution != model.CodeyMarketDistributionMarket {
		return DownloadInfo{}, newError(ErrCodeIntegrityMismatch, "release object reference is inconsistent with the catalog")
	}
	ttl := time.Duration(s.Cfg.PresignSeconds) * time.Second
	signedURL, signErr := s.Store.PresignGet(uploadCtx, release.ReleaseObjectKey, ttl)
	if signErr != nil {
		s.setFailure("presign")
		return DownloadInfo{}, wrapError(ErrCodeMarketOffline, "failed to sign the download URL", signErr)
	}
	return DownloadInfo{
		URL:       signedURL,
		ExpiresAt: rfc3339(Now().Add(ttl)),
		Sha256:    matched.Payload.Sha256,
		SizeBytes: matched.Payload.SizeBytes,
		Format:    matched.Payload.Format,
	}, nil
}

// MediaAsset is the served image asset.
type MediaAsset struct {
	Bytes       []byte
	ContentType string
	Sha256      string
}

// GetMedia returns a media object only when a currently listed extension
// references the asset id as a published screenshot. Arbitrary object reads
// are impossible: the asset id must resolve to an immutable media row whose
// sha256 and object key agree.
func (s *Service) GetMedia(ctx context.Context, assetId string) (MediaAsset, *MarketError) {
	if err := s.ensureAvailable(); err != nil {
		return MediaAsset{}, err
	}
	if !strings.HasPrefix(assetId, "med_") {
		return MediaAsset{}, notFound("media not found")
	}
	cached, err := s.LoadSnapshot()
	if err != nil {
		return MediaAsset{}, err
	}
	referenced := false
	for _, entry := range cached.snapshot.Entries {
		for _, shot := range cached.details[entry.ExtensionId].Screenshots {
			if shot == assetId {
				referenced = true
				break
			}
		}
		if referenced {
			break
		}
	}
	if !referenced {
		return MediaAsset{}, notFound("media not found")
	}
	var asset model.CodeyMarketAsset
	if err := model.DB.Where("asset_id = ? AND purpose = ?", assetId, model.CodeyMarketAssetPurposeMedia).First(&asset).Error; err != nil {
		return MediaAsset{}, notFound("media not found")
	}
	if asset.Status != model.CodeyMarketAssetStatusImmutable || asset.ObjectKey != s.mediaKey(asset.Sha256) || (asset.ContentType != "image/png" && asset.ContentType != "image/jpeg") {
		return MediaAsset{}, notFound("media not found")
	}
	body, readErr := s.Store.Get(ctx, asset.ObjectKey)
	if readErr != nil {
		return MediaAsset{}, marketOffline()
	}
	defer body.Close()
	bytesData, readErr := readBounded(body, LimitImageBytes)
	if readErr != nil {
		return MediaAsset{}, wrapError(ErrCodeMarketOffline, "failed to read media", readErr)
	}
	if sha256Hex(bytesData) != asset.Sha256 || int64(len(bytesData)) != asset.SizeBytes {
		return MediaAsset{}, newError(ErrCodeIntegrityMismatch, "media object failed digest verification")
	}
	return MediaAsset{Bytes: bytesData, ContentType: asset.ContentType, Sha256: asset.Sha256}, nil
}

// UploadMedia decodes, bounds, and re-encodes an image, then stores it under
// the content-addressed media key.
func (s *Service) UploadMedia(actor Actor, raw []byte) (map[string]any, *MarketError) {
	if err := s.ensureAvailable(); err != nil {
		return nil, err
	}
	if int64(len(raw)) > LimitImageBytes {
		return nil, newError(ErrCodeInvalidPackage, "image exceeds the 2 MiB limit")
	}
	encoded, contentType, err := ProcessImage(raw)
	if err != nil {
		return nil, newError(ErrCodeInvalidPackage, "image could not be decoded or exceeds the pixel limits")
	}
	if int64(len(encoded)) > LimitImageBytes {
		return nil, newError(ErrCodeInvalidPackage, "encoded image exceeds the limit")
	}
	sha := sha256Hex(encoded)
	key := s.mediaKey(sha)
	if putErr := s.putObjectIfAbsent(key, encoded, contentType); putErr != nil {
		s.setFailure("media-put")
		return nil, wrapError(ErrCodeMarketOffline, "failed to store media", putErr)
	}
	now := Now().Unix()
	asset := model.CodeyMarketAsset{
		AssetId: model.NewCodeyAssetID(), ObjectKey: key, Purpose: model.CodeyMarketAssetPurposeMedia,
		ContentType: contentType, Sha256: sha, SizeBytes: int64(len(encoded)),
		Status: model.CodeyMarketAssetStatusImmutable, CreatedBy: actor.UserId, CreatedAt: now,
	}
	err = model.DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("object_key = ?", key).FirstOrCreate(&asset).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "media.upload", ActorUserId: actor.UserId,
			RequestHash: requestHash("media.upload", asset.AssetId), Result: "success", CreatedAt: now,
		})
	})
	if err != nil {
		return nil, asMarketOrOffline(err, "failed to record media")
	}
	return map[string]any{
		"assetId":     asset.AssetId,
		"url":         "/api/codey/market/v1/media/" + asset.AssetId,
		"sha256":      sha,
		"sizeBytes":   asset.SizeBytes,
		"contentType": contentType,
	}, nil
}

func revisionConflictData(message, currentRevision string) *MarketError {
	m := newError(ErrCodeRevisionConflict, message)
	m.Data = map[string]any{"catalogRevision": currentRevision}
	return m
}
