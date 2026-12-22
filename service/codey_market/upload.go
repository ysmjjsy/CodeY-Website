package codey_market

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"maps"
	"os"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"gorm.io/gorm"
)

// Upload and review. Each upload creates a new staging object with a fresh
// upload id; the previous staging object becomes unreferenced and any prior
// approval or review of the release is invalidated, because the content the
// approval bound no longer exists.

// UploadPayload accepts a bounded multipart member or the exact nested JSON
// value of mcpTemplate. Both use the same validation and review transitions.
func (s *Service) UploadPayload(actor Actor, id string, body io.Reader, template bool) (ReleaseView, *MarketError) {
	var empty ReleaseView
	if err := s.ensureAvailable(); err != nil {
		return empty, err
	}
	current, err := loadRelease(id)
	if err != nil {
		return empty, asMarketOrOffline(err, "failed to load release")
	}
	ext, merr := loadExtension(current.ExtensionId)
	if merr != nil {
		return empty, merr
	}
	if ext.Distribution != model.CodeyMarketDistributionMarket || current.Status == model.CodeyMarketReleaseStatusPublished || current.Status == model.CodeyMarketReleaseStatusRevoked {
		return empty, newError(ErrCodeReleaseUnavailable, "published, bundled or revoked releases are immutable")
	}
	if template && ext.Kind != model.CodeyMarketKindMCP {
		return empty, invalidRequest("only MCP accepts a JSON template")
	}
	spool, err := os.CreateTemp("", "codey-upload-*")
	if err != nil {
		return empty, marketOffline()
	}
	defer os.Remove(spool.Name())
	defer spool.Close()
	h := sha256.New()
	limit := payloadLimitForKind(ext.Kind)
	size, err := io.Copy(io.MultiWriter(spool, h), io.LimitReader(body, limit+1))
	if err != nil {
		return empty, invalidRequest("upload could not be read")
	}
	report := ValidatePayload(ext.Kind, spool, size)
	crossCheckIdentity(report, ext, current)
	sha := hex.EncodeToString(h.Sum(nil))
	uploadID := model.NewCodeyUploadID()
	key := ""
	now := Now().Unix()
	ctx, cancel := contextWithTimeout()
	defer cancel()
	// Never persist rejected JSON, which may contain real credentials.
	if report.Valid {
		key = s.stagedKey(uploadID)
		if _, err = spool.Seek(0, io.SeekStart); err != nil {
			return empty, marketOffline()
		}
		if err = s.Store.Put(ctx, key, spool, "application/octet-stream"); err != nil {
			s.setFailure("upload-put")
			return empty, marketOffline()
		}
	} else {
		report.Extracted = map[string]any{}
		if size > limit {
			size = 0
			sha = ""
		}
	}
	reportJSON, _ := common.Marshal(report)
	var r model.CodeyMarketRelease
	err = model.DB.Transaction(func(tx *gorm.DB) error {
		if err := loadReleaseForUpdate(tx, id, &r); err != nil {
			return err
		}
		if r.EditRevision != current.EditRevision {
			return revisionConflict("release changed during upload")
		}
		if r.StagingObjectKey != "" {
			if err := tx.Model(&model.CodeyMarketAsset{}).Where("object_key = ?", r.StagingObjectKey).Update("status", model.CodeyMarketAssetStatusUnreferenced).Error; err != nil {
				return err
			}
		}
		r.StagingObjectKey, r.StagingUploadId = key, uploadID
		r.PayloadSha256, r.PayloadSizeBytes, r.PayloadFormat = sha, size, payloadFormatFor(ext.Kind)
		r.ValidationReport, r.ValidationErrorCode = string(reportJSON), firstErrorCode(report)
		r.ApprovedBy, r.ApprovedMetaRev, r.ApprovedAt = 0, 0, 0
		r.ApprovedSha256, r.ApprovalNote, r.RejectionReason = "", "", ""
		r.Status = model.CodeyMarketReleaseStatusInvalid
		r.PayloadFacts = "{}"
		if report.Valid {
			r.Status = model.CodeyMarketReleaseStatusReady
			applyExtractedFacts(&r, report.Extracted)
			if err := tx.Create(&model.CodeyMarketAsset{AssetId: model.NewCodeyAssetID(), UploadId: uploadID, ObjectKey: key, Purpose: model.CodeyMarketAssetPurposePayload, ContentType: "application/octet-stream", Sha256: sha, SizeBytes: size, Status: model.CodeyMarketAssetStatusStaging, CreatedBy: actor.UserId, CreatedAt: now, ExpiresAt: now + 7*24*3600}).Error; err != nil {
				return err
			}
		}
		r.EditRevision++
		r.UpdatedAt = now
		if err := tx.Save(&r).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{Action: "release.upload", ActorUserId: actor.UserId, ExtensionId: r.ExtensionId, ReleaseId: id, Reason: firstErrorCode(report), BeforeRevision: current.EditRevision, AfterRevision: r.EditRevision, RequestHash: requestHash("release.upload", id, sha), Result: resultWord(report.Valid), ResultData: reportSummary(report), CreatedAt: now})
	})
	if err != nil {
		if key != "" {
			_ = s.Store.Delete(ctx, key)
		}
		return empty, asMarketOrOffline(err, "failed to record upload")
	}
	view := releaseView(r)
	if !report.Valid {
		code := ErrCodeInvalidPackage
		if firstErrorCode(report) == ErrCodeIdentityConflict {
			code = ErrCodeIdentityConflict
		}
		return view, &MarketError{Code: code, Message: "package failed validation", Data: map[string]any{"release": view, "validation": report}}
	}
	return view, nil
}

// crossCheckIdentity verifies that what the package says about itself
// matches the registered extension identity and the release version.
func crossCheckIdentity(report *ValidationReport, ext model.CodeyMarketExtension, release model.CodeyMarketRelease) {
	if !report.Valid {
		return
	}
	if ext.Kind == model.CodeyMarketKindPlugin {
		pluginId, _ := report.Extracted["pluginId"].(string)
		pluginVersion, _ := report.Extracted["pluginVersion"].(string)
		if ext.RuntimeKey != nil && pluginId != *ext.RuntimeKey {
			report.addError("identity-conflict", "codey.id", "package codey.id does not match the extension runtimeKey", "")
		}
		if pluginVersion != release.Version {
			report.addError("version-mismatch", "version", "package.json version does not match the release version", "")
		}
	}
	if ext.Kind == model.CodeyMarketKindSkill {
		skillName, _ := report.Extracted["skillName"].(string)
		if ext.RuntimeKey != nil && skillName != *ext.RuntimeKey {
			report.addError("identity-conflict", "skillName", "package skillName does not match the extension runtimeKey", "")
		}
	}
	if ext.Kind == model.CodeyMarketKindMCP {
		name, _ := report.Extracted["name"].(string)
		if ext.RuntimeKey != nil && name != *ext.RuntimeKey {
			report.addError("identity-conflict", "name", "template name does not match the extension runtimeKey", "")
		}
	}
}

func firstErrorCode(report *ValidationReport) string {
	if report.Valid || len(report.Errors) == 0 {
		return ""
	}
	return report.Errors[0].Code
}

func resultWord(ok bool) string {
	if ok {
		return "success"
	}
	return "rejected"
}

func reportSummary(report *ValidationReport) string {
	data, _ := common.Marshal(map[string]any{"valid": report.Valid, "errors": len(report.Errors)})
	return string(data)
}

func applyExtractedFacts(release *model.CodeyMarketRelease, extracted map[string]any) {
	facts := maps.Clone(extracted)
	delete(facts, "skillDocBytes")
	delete(facts, "pluginVersion")
	data, _ := common.Marshal(facts)
	release.PayloadFacts = string(data)
}

// ---------- review ----------

// SubmitRelease moves a validated release into review.
func (s *Service) SubmitRelease(actor Actor, releaseId string, expectedRevision int64) (ReleaseView, *MarketError) {
	var release model.CodeyMarketRelease
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := loadReleaseForUpdate(tx, releaseId, &release); err != nil {
			return err
		}
		if release.EditRevision != expectedRevision {
			return revisionConflict("release was modified; reload and retry")
		}
		if release.Status != model.CodeyMarketReleaseStatusReady && release.Status != model.CodeyMarketReleaseStatusRejected {
			return newError(ErrCodeInvalidRequest, "only validated or rejected releases can be submitted")
		}
		release.Status = model.CodeyMarketReleaseStatusPendingReview
		release.RejectionReason = ""
		release.EditRevision++
		release.UpdatedAt = Now().Unix()
		if err := tx.Save(&release).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "release.submit", ActorUserId: actor.UserId, ExtensionId: release.ExtensionId, ReleaseId: releaseId,
			BeforeRevision: expectedRevision, AfterRevision: release.EditRevision, Result: "success", CreatedAt: release.UpdatedAt,
		})
	})
	if err != nil {
		return ReleaseView{}, asMarketOrOffline(err, "failed to submit release")
	}
	return releaseView(release), nil
}

// ApproveRelease binds the current payload digest and metadata revision to
// the approver. Any later upload or edit changes those values and voids the
// approval; publish re-verifies the binding.
func (s *Service) ApproveRelease(actor Actor, releaseId string, input ReviewInput) (ReleaseView, *MarketError) {
	var release model.CodeyMarketRelease
	var ext model.CodeyMarketExtension
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := loadReleaseForUpdate(tx, releaseId, &release); err != nil {
			return err
		}
		if err := model.LockForUpdate(tx).Where("extension_id = ?", release.ExtensionId).First(&ext).Error; err != nil {
			return err
		}
		if release.EditRevision != input.ExpectedRevision {
			return revisionConflict("release was modified; reload and retry")
		}
		if release.Status != model.CodeyMarketReleaseStatusPendingReview {
			return newError(ErrCodeReviewStale, "only releases pending review can be approved")
		}
		if release.StagingObjectKey == "" || release.PayloadSha256 == "" {
			return newError(ErrCodeInvalidRequest, "release has no validated payload")
		}
		release.Status = model.CodeyMarketReleaseStatusApproved
		release.ApprovedSha256 = release.PayloadSha256
		release.ApprovedMetaRev = ext.ContentRevision
		release.ApprovedBy = actor.UserId
		release.ApprovedAt = Now().Unix()
		release.ApprovalNote = truncate(input.Note, 1024)
		release.RejectionReason = ""
		release.EditRevision++
		release.UpdatedAt = release.ApprovedAt
		if err := tx.Save(&release).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "release.approve", ActorUserId: actor.UserId, ExtensionId: release.ExtensionId, ReleaseId: releaseId,
			Reason: release.ApprovedSha256, BeforeRevision: input.ExpectedRevision, AfterRevision: release.EditRevision, Result: "success", CreatedAt: release.UpdatedAt,
		})
	})
	if err != nil {
		return ReleaseView{}, asMarketOrOffline(err, "failed to approve release")
	}
	return releaseView(release), nil
}

// RejectRelease records a mandatory reason.
func (s *Service) RejectRelease(actor Actor, releaseId string, input ReviewInput) (ReleaseView, *MarketError) {
	if strings.TrimSpace(input.Reason) == "" {
		return ReleaseView{}, invalidRequest("reason is required")
	}
	var release model.CodeyMarketRelease
	err := model.DB.Transaction(func(tx *gorm.DB) error {
		if err := loadReleaseForUpdate(tx, releaseId, &release); err != nil {
			return err
		}
		if release.EditRevision != input.ExpectedRevision {
			return revisionConflict("release was modified; reload and retry")
		}
		if release.Status != model.CodeyMarketReleaseStatusPendingReview && release.Status != model.CodeyMarketReleaseStatusApproved {
			return newError(ErrCodeReviewStale, "only pending or approved releases can be rejected")
		}
		release.Status = model.CodeyMarketReleaseStatusRejected
		release.RejectionReason = truncate(strings.TrimSpace(input.Reason), 1024)
		release.ApprovedSha256 = ""
		release.ApprovedMetaRev = 0
		release.ApprovedBy = 0
		release.ApprovedAt = 0
		release.EditRevision++
		release.UpdatedAt = Now().Unix()
		if err := tx.Save(&release).Error; err != nil {
			return err
		}
		return recordAction(tx, model.CodeyMarketAction{
			Action: "release.reject", ActorUserId: actor.UserId, ExtensionId: release.ExtensionId, ReleaseId: releaseId,
			Reason: release.RejectionReason, BeforeRevision: input.ExpectedRevision, AfterRevision: release.EditRevision, Result: "success", CreatedAt: release.UpdatedAt,
		})
	})
	if err != nil {
		return ReleaseView{}, asMarketOrOffline(err, "failed to reject release")
	}
	return releaseView(release), nil
}

func loadReleaseForUpdate(tx *gorm.DB, releaseId string, release *model.CodeyMarketRelease) error {
	err := model.LockForUpdate(tx).Where("release_id = ?", releaseId).First(release).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return notFound("release not found")
	}
	return err
}

func truncate(v string, n int) string {
	if len(v) <= n {
		return v
	}
	for n > 0 && !utf8.RuneStart(v[n]) {
		n--
	}
	return v[:n]
}
