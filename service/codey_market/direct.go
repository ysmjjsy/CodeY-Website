package codey_market

import (
	"errors"
	"io"
	"os"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"gorm.io/gorm"
)

// DirectPublishRequest is the admin console's one-step publish shape. The
// extension block is required when creating a new extension and ignored when
// extensionId names an existing one; release carries the new version.
type DirectPublishRequest struct {
	ExtensionId string            `json:"extensionId,omitempty"`
	Extension   ExtensionInput    `json:"extension"`
	Release     ReleaseInput      `json:"release"`
	McpTemplate common.RawMessage `json:"mcpTemplate,omitempty"`
}

type DirectPublishResult struct {
	Extension ExtensionView `json:"extension"`
	Release   ReleaseView   `json:"release"`
}

func extractedString(extracted map[string]any, key string) string {
	value, _ := extracted[key].(string)
	return value
}

func directReleaseDefaults(input ReleaseInput) (ReleaseInput, *MarketError) {
	if len(input.Version) > 32 || !validSemver(input.Version) {
		return input, invalidRequest("version must be strict semver (MAJOR.MINOR.PATCH)")
	}
	if input.MinCodeYVersion == "" {
		input.MinCodeYVersion = "0.1.0"
	}
	if len(input.MinCodeYVersion) > 24 || !semverLooseCheck.MatchString(input.MinCodeYVersion) {
		return input, invalidRequest("minCodeYVersion must be MAJOR.MINOR.PATCH")
	}
	if len(input.Targets) == 0 {
		input.Targets = slices.Clone(validTargets)
	}
	if err := validateTargets(input.Targets); err != nil {
		return input, err
	}
	if err := validateLocalized("changelog", input.Changelog, false, maxTextLen); err != nil {
		return input, err
	}
	return input, nil
}

// directSlug derives the public URL slug from the package identity when the
// admin did not provide one.
func directSlug(raw string) string {
	var b strings.Builder
	pendingDash := false
	for _, r := range strings.ToLower(raw) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			if pendingDash && b.Len() > 0 {
				b.WriteByte('-')
			}
			pendingDash = false
			b.WriteRune(r)
			continue
		}
		pendingDash = true
	}
	slug := strings.Trim(b.String(), "-")
	if len(slug) > 64 {
		slug = strings.Trim(slug[:64], "-")
	}
	if len(slug) < 3 {
		slug = "codey-" + slug
	}
	return strings.Trim(slug, "-")
}

// PublishDirect creates the extension (when extensionId is empty), opens the
// release, validates the package and publishes it without the manual review
// steps. The package identity and the plugin version are authoritative: a
// plugin always publishes its package.json version.
func (s *Service) PublishDirect(actor Actor, req DirectPublishRequest, payload io.Reader) (DirectPublishResult, *MarketError) {
	var result DirectPublishResult
	if err := s.ensureAvailable(); err != nil {
		return result, err
	}
	if payload == nil {
		return result, invalidRequest("payload is required")
	}
	creating := req.ExtensionId == ""
	kind := req.Extension.Kind
	var existing model.CodeyMarketExtension
	if creating {
		if err := validateKind(kind); err != nil {
			return result, err
		}
	} else {
		ext, merr := loadExtension(req.ExtensionId)
		if merr != nil {
			return result, merr
		}
		if ext.Distribution != model.CodeyMarketDistributionMarket {
			return result, invalidRequest("bundled extensions cannot be published here")
		}
		if req.Extension.Kind != "" && req.Extension.Kind != ext.Kind {
			return result, invalidRequest("extension kind cannot change")
		}
		kind = ext.Kind
		existing = ext
	}
	spool, err := os.CreateTemp("", "codey-direct-*")
	if err != nil {
		return result, marketOffline()
	}
	defer os.Remove(spool.Name())
	defer spool.Close()
	limit := payloadLimitForKind(kind)
	size, err := io.Copy(spool, io.LimitReader(payload, limit+1))
	if err != nil {
		return result, invalidRequest("upload could not be read")
	}
	report := ValidatePayload(kind, spool, size)
	if !report.Valid {
		report.Extracted = map[string]any{}
		return result, &MarketError{
			Code:    ErrCodeInvalidPackage,
			Message: "package failed validation",
			Data:    map[string]any{"validation": report},
		}
	}
	runtimeKey := req.Extension.RuntimeKey
	if creating {
		if runtimeKey == "" {
			switch kind {
			case model.CodeyMarketKindPlugin:
				runtimeKey = extractedString(report.Extracted, "pluginId")
			case model.CodeyMarketKindSkill:
				runtimeKey = extractedString(report.Extracted, "skillName")
			case model.CodeyMarketKindMCP:
				runtimeKey = extractedString(report.Extracted, "name")
			}
		}
		req.Extension.RuntimeKey = runtimeKey
	} else if existing.RuntimeKey != nil {
		runtimeKey = *existing.RuntimeKey
	}
	if kind == model.CodeyMarketKindPlugin {
		if version := extractedString(report.Extracted, "pluginVersion"); version != "" {
			req.Release.Version = version
		}
	}
	release, merr := directReleaseDefaults(req.Release)
	if merr != nil {
		return result, merr
	}
	req.Release = release
	var extForCheck model.CodeyMarketExtension
	if creating {
		if req.Extension.Slug == "" {
			req.Extension.Slug = directSlug(runtimeKey)
		}
		if req.Extension.Icon == "" {
			req.Extension.Icon = "puzzle"
		}
		extForCheck = model.CodeyMarketExtension{Kind: kind}
		if runtimeKey != "" {
			extForCheck.RuntimeKey = &runtimeKey
		}
		req.Extension, merr = normalizeExtensionInput(req.Extension)
		if merr != nil {
			return result, merr
		}
	} else {
		extForCheck = existing
	}
	crossCheckIdentity(report, extForCheck, model.CodeyMarketRelease{Version: req.Release.Version})
	if !report.Valid {
		code := ErrCodeInvalidPackage
		if firstErrorCode(report) == ErrCodeIdentityConflict {
			code = ErrCodeIdentityConflict
		}
		return result, &MarketError{
			Code:    code,
			Message: "package does not match this extension",
			Data:    map[string]any{"validation": report},
		}
	}
	extensionId := req.ExtensionId
	if creating {
		ext, merr := s.CreateExtension(actor, req.Extension)
		if merr != nil {
			return result, merr
		}
		extensionId = ext.ExtensionId
	}
	var view ReleaseView
	var reusable *model.CodeyMarketRelease
	if !creating {
		var prior model.CodeyMarketRelease
		err := model.DB.Where("extension_id = ? AND version = ?", extensionId, req.Release.Version).First(&prior).Error
		switch {
		case err == nil && (prior.Status == model.CodeyMarketReleaseStatusPublished || prior.Status == model.CodeyMarketReleaseStatusRevoked):
			return result, newError(ErrCodeIdentityConflict, "this version has already been published")
		case err == nil:
			reusable = &prior
		case !errors.Is(err, gorm.ErrRecordNotFound):
			return result, marketOffline()
		}
	}
	if reusable != nil {
		view = releaseView(*reusable)
	} else {
		view, merr = s.CreateRelease(actor, extensionId, req.Release)
		if merr != nil {
			return result, merr
		}
	}
	if _, err := spool.Seek(0, io.SeekStart); err != nil {
		return result, marketOffline()
	}
	view, merr = s.UploadPayload(actor, view.ReleaseId, spool, kind == model.CodeyMarketKindMCP)
	if merr != nil {
		return result, merr
	}
	view, merr = s.approveDirect(actor, view.ReleaseId, view.EditRevision)
	if merr != nil {
		return result, merr
	}
	view, merr = s.PublishRelease(actor, view.ReleaseId, PublishInput{}, "direct:"+view.ReleaseId)
	if merr != nil {
		return result, merr
	}
	detail, merr := s.GetExtension(extensionId)
	if merr != nil {
		return result, merr
	}
	return DirectPublishResult{Extension: detail, Release: view}, nil
}

// approveDirect records the publisher's own approval inside the same direct
// action, keeping the immutable publish path and its integrity checks intact.
func (s *Service) approveDirect(actor Actor, releaseId string, expectedRevision int64) (ReleaseView, *MarketError) {
	var release model.CodeyMarketRelease
	var ext model.CodeyMarketExtension
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := loadReleaseForUpdate(tx, releaseId, &release); err != nil {
			return err
		}
		if err := model.LockForUpdate(tx).Where("extension_id = ?", release.ExtensionId).First(&ext).Error; err != nil {
			return err
		}
		if release.EditRevision != expectedRevision {
			return revisionConflict("release was modified; reload and retry")
		}
		if release.Status != model.CodeyMarketReleaseStatusReady || release.StagingObjectKey == "" || release.PayloadSha256 == "" {
			return newError(ErrCodeInvalidRequest, "only validated releases can be published")
		}
		now := Now().Unix()
		release.Status = model.CodeyMarketReleaseStatusApproved
		release.ApprovedSha256 = release.PayloadSha256
		release.ApprovedMetaRev = ext.ContentRevision
		release.ApprovedBy = actor.UserId
		release.ApprovedAt = now
		release.RejectionReason = ""
		release.EditRevision++
		release.UpdatedAt = now
		if err := tx.Save(&release).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "release.approve", ActorUserId: actor.UserId, ExtensionId: release.ExtensionId, ReleaseId: releaseId,
			Reason: "direct", BeforeRevision: expectedRevision, AfterRevision: release.EditRevision, Result: "success", CreatedAt: now,
		})
	})
	if err != nil {
		return ReleaseView{}, asMarketOrOffline(err, "failed to approve release")
	}
	return releaseView(release), nil
}
