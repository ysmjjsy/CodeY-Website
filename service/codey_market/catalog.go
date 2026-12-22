package codey_market

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/objectstore"
	"gorm.io/gorm"
)

// A candidate contains only the rows to change. Each existing row carries
// its next edit revision. All externally visible state is frozen at publish.
type catalogChange struct {
	head       model.CodeyMarketHead
	extensions []model.CodeyMarketExtension
	releases   []model.CodeyMarketRelease
	asset      *model.CodeyMarketAsset
	action     model.CodeyMarketAction
}

func (s *Service) beginChange(actor Actor, action string, key, hash string) (*catalogChange, *MarketError) {
	if !s.Available() || s.Signer == nil {
		return nil, marketOffline()
	}
	head, err := model.GetCodeyMarketHead(nil)
	if err != nil {
		return nil, asMarketOrOffline(err, "catalog head is unavailable")
	}
	ledger := model.CodeyMarketAction{ActorUserId: actor.UserId, Action: action, RequestHash: hash, BeforeRevision: head.CatalogRevision, AfterRevision: head.CatalogRevision + 1, Result: "success", CreatedAt: Now().Unix()}
	if key != "" {
		ledger.IdempotencyKey = &key
	}
	return &catalogChange{head: head, action: ledger}, nil
}

// Project the changed rows onto the current catalog without mutating live
// state. An intervening catalog change invalidates the entire candidate.
func (c *catalogChange) project() ([]model.CodeyMarketExtension, []model.CodeyMarketRelease, error) {
	exts, rels, err := loadSnapshotState(model.DB)
	if err != nil {
		return nil, nil, err
	}
	byExt := make(map[string]int, len(exts))
	for i := range exts {
		byExt[exts[i].ExtensionId] = i
	}
	for _, e := range c.extensions {
		if i, ok := byExt[e.ExtensionId]; ok {
			exts[i] = e
		} else {
			exts = append(exts, e)
		}
	}
	byRel := make(map[string]int, len(rels))
	for i := range rels {
		byRel[rels[i].ReleaseId] = i
	}
	for _, r := range c.releases {
		if i, ok := byRel[r.ReleaseId]; ok {
			rels[i] = r
		} else {
			rels = append(rels, r)
		}
	}
	return exts, rels, nil
}

func (s *Service) candidate(c *catalogChange) (model.CodeyMarketSnapshot, error) {
	var row model.CodeyMarketSnapshot
	exts, rels, err := c.project()
	if err != nil {
		return row, err
	}
	now := Now()
	revision := c.head.CatalogRevision + 1
	expires := now.Add(time.Duration(s.Cfg.SnapshotValidityHrs) * time.Hour)
	snapshot, err := BuildSnapshot(exts, rels, revision, rfc3339(now), rfc3339(expires))
	if err != nil {
		return row, err
	}
	raw, err := RenderSnapshotJSON(snapshot)
	if err != nil {
		return row, err
	}
	details := make(map[string]extensionMeta)
	for _, e := range exts {
		if e.Status != model.CodeyMarketExtensionStatusListed || e.PublishedReleaseId == "" {
			continue
		}
		var meta extensionMeta
		if err := common.UnmarshalJsonStr(e.PublishedMeta, &meta); err != nil {
			return row, err
		}
		details[e.ExtensionId] = meta
	}
	metadata, err := common.Marshal(details)
	if err != nil {
		return row, err
	}
	sig, err := s.Signer.Sign(raw)
	if err != nil {
		return row, wrapError(ErrCodeMarketOffline, "catalog signing failed", err)
	}
	sha := sha256Hex(raw)
	row = model.CodeyMarketSnapshot{Revision: revision, SnapshotJSON: string(raw), DetailsJSON: string(metadata), Sha256: sha, KeyId: s.Signer.KeyId(), SignatureBase64: sig, IssuedAt: now.Unix(), ExpiresAt: expires.Unix(), ArtifactKey: s.snapshotKey(revision, sha), Reason: c.action.Action, CreatedBy: c.action.ActorUserId, CreatedAt: now.Unix()}
	return row, nil
}

// All S3 and signing work completes before locking. A failed commit can
// leave an unreferenced private object but can never expose that candidate.
func (s *Service) advanceCatalog(c *catalogChange, result any) *MarketError {
	row, err := s.candidate(c)
	if err != nil {
		s.setFailure("snapshot-sign")
		return asMarketOrOffline(err, "failed to build catalog")
	}
	if err := s.putObjectIfAbsent(row.ArtifactKey, []byte(row.SnapshotJSON), "application/json"); err != nil {
		s.setFailure("snapshot-archive")
		return asMarketOrOffline(err, "failed to archive catalog")
	}
	data, err := common.Marshal(result)
	if err != nil {
		return asMarketOrOffline(err, "failed to record result")
	}
	c.action.ResultData = string(data)
	err = model.DB.Transaction(func(tx *gorm.DB) error {
		head, err := model.GetCodeyMarketHead(model.LockForUpdate(tx))
		if err != nil {
			return err
		}
		if head.CatalogRevision != c.head.CatalogRevision {
			return revisionConflict("catalog advanced while publishing")
		}
		if err := c.apply(tx); err != nil {
			return err
		}
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if err := recordAction(tx, c.action); err != nil {
			return err
		}
		update := tx.Model(&model.CodeyMarketHead{}).Where("row_key = ? AND catalog_revision = ?", 1, head.CatalogRevision).Updates(map[string]any{"catalog_revision": row.Revision, "snapshot_id": row.Id, "updated_at": row.IssuedAt, "updated_by": row.Reason})
		if update.Error != nil {
			return update.Error
		}
		if update.RowsAffected != 1 {
			return revisionConflict("catalog advanced while publishing")
		}
		return nil
	})
	if err != nil {
		if isUniqueViolation(err) {
			return revisionConflict("catalog or identity changed concurrently")
		}
		s.setFailure("commit")
		return asMarketOrOffline(err, "catalog commit failed")
	}
	s.setFailure("")
	s.RefreshAfterCommit()
	return nil
}

func (c *catalogChange) apply(tx *gorm.DB) error {
	// Lock in the same order as review: release before extension.
	for i := range c.releases {
		r := &c.releases[i]
		if r.Id == 0 {
			continue
		}
		var prev model.CodeyMarketRelease
		if err := loadReleaseForUpdate(tx, r.ReleaseId, &prev); err != nil {
			return err
		}
		if prev.EditRevision+1 != r.EditRevision {
			return revisionConflict("release changed while publishing")
		}
		if c.action.Action == "release.publish" {
			var e model.CodeyMarketExtension
			if err := loadExtensionForUpdate(tx, r.ExtensionId, &e); err != nil {
				return err
			}
			if prev.Status != model.CodeyMarketReleaseStatusApproved || !matchesApprovalBinding(prev, e) || prev.PayloadSha256 != r.PayloadSha256 || prev.StagingObjectKey != r.StagingObjectKey {
				return newError(ErrCodeReviewStale, "approval changed while publishing")
			}
		}
	}
	for i := range c.extensions {
		e := &c.extensions[i]
		if e.Id == 0 {
			if err := tx.Create(e).Error; err != nil {
				return err
			}
		} else {
			var prev model.CodeyMarketExtension
			if err := loadExtensionForUpdate(tx, e.ExtensionId, &prev); err != nil {
				return err
			}
			if prev.EditRevision+1 != e.EditRevision {
				return revisionConflict("extension changed while publishing")
			}
			if err := tx.Save(e).Error; err != nil {
				return err
			}
		}
		if c.action.Action == "curation.update" || c.action.Action == "extension.edit" || c.action.Action == "release.publish" || c.action.Action == "catalog.import_bundled" {
			var meta extensionMeta
			if e.PublishedMeta != "" {
				if err := common.UnmarshalJsonStr(e.PublishedMeta, &meta); err != nil {
					return err
				}
			}
			if meta.Category != "" {
				if err := tx.Where("extension_id = ?", e.ExtensionId).Delete(&model.CodeyMarketCategoryLink{}).Error; err != nil {
					return err
				}
				if err := tx.Create(&model.CodeyMarketCategoryLink{ExtensionId: e.ExtensionId, CategoryKey: meta.Category, CreatedAt: c.action.CreatedAt}).Error; err != nil {
					return err
				}
			}
		}
	}
	for i := range c.releases {
		r := &c.releases[i]
		if err := tx.Save(r).Error; err != nil {
			return err
		}
		if c.asset != nil {
			if err := tx.Model(&model.CodeyMarketAsset{}).Where("object_key = ?", r.StagingObjectKey).Update("status", model.CodeyMarketAssetStatusUnreferenced).Error; err != nil {
				return err
			}
		}
	}
	if c.asset != nil {
		return tx.Create(c.asset).Error
	}
	return nil
}

func (s *Service) ReSign(actor Actor) (map[string]any, *MarketError) {
	c, err := s.beginChange(actor, "catalog.re-sign", "", requestHash("catalog.re-sign", actor.UserId))
	if err != nil {
		return nil, err
	}
	if c.head.CatalogRevision == 0 {
		return nil, newError(ErrCodeReleaseUnavailable, "no catalog has been published yet")
	}
	result := map[string]any{"reSigned": true, "catalogRevision": revisionString(c.action.AfterRevision)}
	return result, s.advanceCatalog(c, result)
}

func contextWithTimeout() (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.Background(), 30*time.Second)
}

func (s *Service) putObjectIfAbsent(key string, body []byte, contentType string) error {
	ctx, cancel := contextWithTimeout()
	defer cancel()
	return s.storeImmutable(ctx, key, bytes.NewReader(body), contentType, int64(len(body)), sha256Hex(body))
}

func (s *Service) storeImmutable(ctx context.Context, key string, body io.Reader, contentType string, size int64, digest string) error {
	meta, err := s.Store.Head(ctx, key)
	if err != nil {
		return err
	}
	if !meta.Exists {
		if err := s.Store.Put(ctx, key, body, contentType); err != nil && !errors.Is(err, objectstore.ErrObjectExists) {
			return err
		}
	}
	stored, err := s.Store.Get(ctx, key)
	if err != nil {
		return err
	}
	defer stored.Close()
	return verifyStream(stored, io.Discard, size, digest)
}

func verifyStream(r io.Reader, dest io.Writer, size int64, digest string) error {
	h := sha256.New()
	n, err := io.Copy(io.MultiWriter(h, dest), io.LimitReader(r, size+1))
	if err != nil {
		return err
	}
	if n != size || fmt.Sprintf("%x", h.Sum(nil)) != digest {
		return newError(ErrCodeIntegrityMismatch, "stored object failed digest verification")
	}
	return nil
}
