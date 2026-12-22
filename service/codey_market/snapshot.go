package codey_market

import (
	"cmp"
	"slices"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"gorm.io/gorm"
)

// Snapshot building. A snapshot is a pure function of committed database
// state plus a revision and timestamps, so it is deterministic and can be
// rebuilt for re-signing. The JSON text produced here is exactly the bytes
// that get signed and stored; serving never re-serializes.

type extensionMeta struct {
	Category    string        `json:"category"`
	Icon        string        `json:"icon"`
	Tags        []string      `json:"tags"`
	DisplayName LocalizedText `json:"displayName"`
	Summary     LocalizedText `json:"summary"`
	Publisher   LocalizedText `json:"publisher"`
	Description LocalizedText `json:"description,omitempty"`
	Screenshots []string      `json:"screenshots,omitempty"`
	UpdatedAt   int64         `json:"updatedAt,omitempty"`
}

func decodeLocalized(text string) LocalizedText {
	out := LocalizedText{}
	if strings.TrimSpace(text) == "" {
		return out
	}
	_ = common.UnmarshalJsonStr(text, &out)
	if len(out) == 0 {
		return nil
	}
	return out
}

func normalizeLocalized(in LocalizedText) LocalizedText {
	out := LocalizedText{}
	for key, value := range in {
		trimmed := strings.TrimSpace(value)
		if trimmed == "" {
			continue
		}
		out[key] = trimmed
	}
	return out
}

// mirrorLocalized fills the missing base language from the other one so the
// v1 contract always carries both en and zh-CN even when an operator writes
// one language only.
func mirrorLocalized(in LocalizedText) LocalizedText {
	out := normalizeLocalized(in)
	if len(out) == 0 {
		return out
	}
	if out["en"] == "" && out["zh-CN"] != "" {
		out["en"] = out["zh-CN"]
	}
	if out["zh-CN"] == "" && out["en"] != "" {
		out["zh-CN"] = out["en"]
	}
	return out
}

// The commit checks the head revision again after building and archiving
// the candidate. Concurrent catalog changes invalidate these reads.
func loadSnapshotState(tx *gorm.DB) (extensions []model.CodeyMarketExtension, releases []model.CodeyMarketRelease, err error) {
	if err := tx.Where("status <> ?", model.CodeyMarketExtensionStatusDraft).Order("extension_id ASC").Find(&extensions).Error; err != nil {
		return nil, nil, err
	}
	if err := tx.Where("status IN ?", []string{model.CodeyMarketReleaseStatusPublished, model.CodeyMarketReleaseStatusRevoked}).Order("extension_id ASC").Order("version ASC").Find(&releases).Error; err != nil {
		return nil, nil, err
	}
	return extensions, releases, nil
}

// distributableRelease reports whether a release may be offered right now.
func distributableRelease(r model.CodeyMarketRelease) bool {
	return r.Status == model.CodeyMarketReleaseStatusPublished && r.RevokedAt == 0
}

func payloadForRelease(r model.CodeyMarketRelease) *SnapshotPayload {
	if r.PayloadFormat == "" {
		return nil
	}
	payload := &SnapshotPayload{
		Format:    r.PayloadFormat,
		Sha256:    r.PayloadSha256,
		SizeBytes: r.PayloadSizeBytes,
	}
	facts := map[string]any{}
	if strings.TrimSpace(r.PayloadFacts) != "" {
		_ = common.UnmarshalJsonStr(r.PayloadFacts, &facts)
	}
	payload.SkillName, _ = facts["skillName"].(string)
	payload.Name, _ = facts["name"].(string)
	payload.Transport, _ = facts["transport"].(string)
	payload.URL, _ = facts["url"].(string)
	payload.AuthMethod, _ = facts["authMethod"].(string)
	if raw, ok := facts["headerNames"].([]any); ok {
		for _, item := range raw {
			if s, ok := item.(string); ok {
				payload.HeaderNames = append(payload.HeaderNames, s)
			}
		}
	}
	if raw, ok := facts["secretNames"].([]any); ok {
		for _, item := range raw {
			if s, ok := item.(string); ok {
				payload.SecretNames = append(payload.SecretNames, s)
			}
		}
	}
	payload.PluginId, _ = facts["pluginId"].(string)
	payload.PluginName, _ = facts["pluginName"].(string)
	return payload
}

// BuildSnapshot assembles the catalog for one revision. PublishedAt values
// and revocation times come from the rows; issuedAt/expiresAt come from the
// caller so re-signing can refresh the validity window.
func BuildSnapshot(extensions []model.CodeyMarketExtension, releases []model.CodeyMarketRelease, revision int64, issuedAt, expiresAt string) (*Snapshot, error) {
	releasesByExt := make(map[string][]model.CodeyMarketRelease, len(extensions))
	for _, r := range releases {
		releasesByExt[r.ExtensionId] = append(releasesByExt[r.ExtensionId], r)
	}
	entries := make([]SnapshotEntry, 0, len(extensions))
	revoked := make([]SnapshotRevocation, 0)
	for _, ext := range extensions {
		extReleases := releasesByExt[ext.ExtensionId]
		for _, r := range extReleases {
			if r.Status == model.CodeyMarketReleaseStatusRevoked {
				revokedAt := r.RevokedAt
				revoked = append(revoked, SnapshotRevocation{
					ExtensionId: r.ExtensionId,
					ReleaseId:   r.ReleaseId,
					Sha256:      r.PayloadSha256,
					RevokedAt:   rfc3339Unix(revokedAt),
					ReasonCode:  r.RevokeReasonCode,
				})
			}
		}
		if ext.Status != model.CodeyMarketExtensionStatusListed {
			continue
		}
		offerable := make([]model.CodeyMarketRelease, 0, len(extReleases))
		for _, r := range extReleases {
			if distributableRelease(r) {
				offerable = append(offerable, r)
			}
		}
		if len(offerable) > 50 {
			return nil, invalidRequest("too many distributable releases for one extension")
		}
		if len(offerable) == 0 {
			continue
		}
		slices.SortFunc(offerable, func(a, b model.CodeyMarketRelease) int {
			return -compareSemver(a.Version, b.Version)
		})
		entries = append(entries, snapshotEntryFor(ext, offerable))
	}
	if len(entries) > 2000 || len(revoked) > 10000 {
		return nil, invalidRequest("catalog exceeds v1 entry limits")
	}
	sortEntries(entries)
	if len(revoked) == 0 {
		revoked = []SnapshotRevocation{}
	}
	slices.SortFunc(revoked, func(a, b SnapshotRevocation) int {
		return cmp.Or(cmp.Compare(a.RevokedAt, b.RevokedAt), cmp.Compare(a.ExtensionId, b.ExtensionId), cmp.Compare(a.ReleaseId, b.ReleaseId))
	})
	return &Snapshot{
		SchemaVersion:   1,
		CatalogRevision: revisionString(revision),
		IssuedAt:        issuedAt,
		ExpiresAt:       expiresAt,
		Entries:         entries,
		RevokedReleases: revoked,
	}, nil
}

func rfc3339Unix(unix int64) string {
	if unix == 0 {
		return ""
	}
	return time.Unix(unix, 0).UTC().Format("2006-01-02T15:04:05Z")
}

func snapshotEntryFor(ext model.CodeyMarketExtension, offerable []model.CodeyMarketRelease) SnapshotEntry {
	meta := extensionMeta{}
	if strings.TrimSpace(ext.PublishedMeta) != "" {
		_ = common.UnmarshalJsonStr(ext.PublishedMeta, &meta)
	}
	// Display texts are frozen at publish time into publishedMeta; the live
	// draft row is only the fallback for entries frozen before the freeze
	// existed. ext.DisplayName is itself JSON text, so both sides decode.
	displayName := meta.DisplayName
	if len(displayName) == 0 {
		displayName = decodeLocalized(ext.DisplayName)
	}
	summary := meta.Summary
	if len(summary) == 0 {
		summary = decodeLocalized(ext.Summary)
	}
	publisher := meta.Publisher
	if len(publisher) == 0 {
		publisher = decodeLocalized(ext.Publisher)
	}
	tags := meta.Tags
	if ext.PublishedMeta == "" {
		tags = ext.GetTags()
		meta.Icon = ext.Icon
		meta.Category = ext.Category
	}
	if len(tags) == 0 {
		tags = nil
	}
	releases := make([]SnapshotRelease, 0, len(offerable))
	for _, r := range offerable {
		releases = append(releases, snapshotReleaseFor(r))
	}
	return SnapshotEntry{
		ExtensionId:  ext.ExtensionId,
		Kind:         ext.Kind,
		Slug:         ext.Slug,
		Distribution: ext.Distribution,
		DisplayName:  displayName,
		Summary:      summary,
		Publisher:    publisher,
		Category:     meta.Category,
		Icon:         meta.Icon,
		Rank:         ext.Rank,
		Featured:     ext.Featured,
		Tags:         tags,
		Releases:     releases,
	}
}

func snapshotReleaseFor(r model.CodeyMarketRelease) SnapshotRelease {
	changelog := decodeLocalized(r.Changelog)
	if len(changelog) == 0 {
		changelog = nil
	}
	return SnapshotRelease{
		ReleaseId:       r.ReleaseId,
		Version:         r.Version,
		MinCodeYVersion: r.MinCodeYVersion,
		Targets:         r.GetTargets(),
		PublishedAt:     rfc3339Unix(r.PublishedAt),
		ManifestSha256:  r.ManifestSha256,
		Changelog:       changelog,
		Payload:         payloadForRelease(r),
	}
}

// sortEntries applies the contract default order: featured desc, rank asc,
// publishedAt desc, extensionId asc.
func sortEntries(entries []SnapshotEntry) {
	slices.SortFunc(entries, func(a, b SnapshotEntry) int {
		if a.Featured != b.Featured {
			if a.Featured {
				return -1
			}
			return 1
		}
		if c := cmp.Compare(a.Rank, b.Rank); c != 0 {
			return c
		}
		if c := cmp.Compare(b.latestPublishedAt(), a.latestPublishedAt()); c != 0 {
			return c
		}
		return cmp.Compare(a.ExtensionId, b.ExtensionId)
	})
}

func (e SnapshotEntry) latestPublishedAt() string {
	if len(e.Releases) == 0 {
		return ""
	}
	return e.Releases[0].PublishedAt
}

// RenderSnapshotJSON produces the exact bytes to sign and store.
func RenderSnapshotJSON(snapshot *Snapshot) ([]byte, error) {
	data, err := common.Marshal(snapshot)
	if err != nil {
		return nil, err
	}
	if len(data) > LimitSnapshotBytes {
		return nil, newError(ErrCodeInvalidRequest, "catalog snapshot exceeds the 8 MiB contract limit")
	}
	return data, nil
}
