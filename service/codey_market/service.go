package codey_market

import (
	"context"
	"errors"
	"strconv"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/objectstore"
	"gorm.io/gorm"
)

// Service is the marketplace core. It composes configuration, object
// storage, signing, and the database. Every public read resolves through
// one immutable snapshot revision; every catalog mutation runs through
// advanceCatalog, which serializes on the head row and never contacts
// object storage or the signer from inside the database transaction.
type Service struct {
	Cfg    Config
	Store  objectstore.Store
	Signer Signer

	mu         sync.RWMutex
	cached     *cachedCatalog
	lastFailed string
}

type cachedCatalog struct {
	revision int64
	etag     string
	payload  []byte
	snapshot Snapshot
	snapRow  model.CodeyMarketSnapshot
	details  map[string]extensionMeta
}

// New builds the service. Building never performs network I/O; a nil store
// or signer is legal and means the corresponding operations return
// market-offline until the operator finishes configuration.
func New(cfg Config, store objectstore.Store) *Service {
	svc := &Service{Cfg: cfg}
	if cfg.Enabled && store != nil {
		if store.CanPresign() {
			svc.Store = store
		} else {
			common.SysError(common.LogText("codey market downloads require a public object storage endpoint"))
		}
	}
	if cfg.SignerConfigured() {
		signer, err := LoadSigner(cfg)
		if err != nil {
			common.SysError(common.LogText("codey market signer init failed: %s", err.Error()))
		} else {
			svc.Signer = signer
		}
	}
	return svc
}

// Available reports whether the market can serve public traffic.
func (s *Service) Available() bool {
	return s != nil && s.Cfg.Enabled && s.Store != nil && s.Signer != nil
}

func (s *Service) ensureAvailable() *MarketError {
	if !s.Available() {
		return marketOffline()
	}
	return nil
}

// Now is overridable in tests so snapshot timestamps are deterministic.
var Now = func() time.Time { return time.Now().UTC() }

func rfc3339(t time.Time) string { return t.UTC().Format(time.RFC3339) }

// LoadSnapshot returns the current signed catalog, refreshing the in-memory
// cache when the head moved. Returns ErrCodeNotFound-style offline error
// when nothing has been published yet.
func (s *Service) LoadSnapshot() (*cachedCatalog, *MarketError) {
	if err := s.ensureAvailable(); err != nil {
		return nil, err
	}
	head, err := model.GetCodeyMarketHead(nil)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, marketOffline()
		}
		return nil, wrapError(ErrCodeMarketOffline, "catalog is unavailable", err)
	}
	s.mu.RLock()
	cached := s.cached
	s.mu.RUnlock()
	if cached != nil && cached.revision == head.CatalogRevision {
		if cached.snapRow.ExpiresAt <= Now().Unix() {
			return nil, marketOffline()
		}
		return cached, nil
	}
	var row model.CodeyMarketSnapshot
	if err := model.DB.Where("revision = ?", head.CatalogRevision).First(&row).Error; err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "catalog snapshot is missing", err)
	}
	if row.ExpiresAt <= Now().Unix() || row.Id != head.SnapshotId || sha256Hex([]byte(row.SnapshotJSON)) != row.Sha256 {
		return nil, marketOffline()
	}
	var details map[string]extensionMeta
	if err := common.UnmarshalJsonStr(row.DetailsJSON, &details); err != nil {
		return nil, marketOffline()
	}
	var snapshot Snapshot
	if err := common.UnmarshalJsonStr(row.SnapshotJSON, &snapshot); err != nil {
		return nil, wrapError(ErrCodeMarketOffline, "catalog snapshot is corrupt", err)
	}
	fresh := &cachedCatalog{
		revision: row.Revision,
		etag:     strongETag(row.Sha256),
		payload:  []byte(row.SnapshotJSON),
		snapshot: snapshot,
		snapRow:  row, details: details,
	}
	s.mu.Lock()
	s.cached = fresh
	s.mu.Unlock()
	return fresh, nil
}

func strongETag(sha string) string { return `"` + sha + `"` }

// CurrentRevision returns the live head revision without loading the
// snapshot; zero when nothing was published.
func (s *Service) CurrentRevision() int64 {
	head, err := model.GetCodeyMarketHead(nil)
	if err != nil {
		return 0
	}
	return head.CatalogRevision
}

// InvalidateCache drops the in-memory catalog so the next read reloads.
func (s *Service) InvalidateCache() {
	s.mu.Lock()
	s.cached = nil
	s.mu.Unlock()
}

func (s *Service) setFailure(stage string) {
	s.mu.Lock()
	s.lastFailed = stage
	s.mu.Unlock()
}

// LastFailure reports the last pipeline stage that failed, for the admin
// status endpoint.
func (s *Service) LastFailure() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.lastFailed
}

// RefreshAfterCommit reloads the cache after a catalog advance; the DB is
// already committed at this point, so a failure only delays visibility.
func (s *Service) RefreshAfterCommit() {
	s.InvalidateCache()
	_, _ = s.LoadSnapshot()
}

// stagedKey is the staging object key for one upload.
func (s *Service) stagedKey(uploadId string) string {
	return "staging/" + uploadId
}

// releaseKey is the immutable release object key.
func (s *Service) releaseKey(kind, extensionId, releaseId, sha, ext string) string {
	return "releases/" + kind + "/" + extensionId + "/" + releaseId + "/" + sha + "." + ext
}

// mediaKey is the content-addressed media key.
func (s *Service) mediaKey(sha string) string {
	return "media/" + sha
}

// snapshotKey is the archived snapshot key.
func (s *Service) snapshotKey(revision int64, sha string) string {
	return "snapshots/" + revisionString(revision) + "/" + sha + ".json"
}

func revisionString(revision int64) string {
	return strconv.FormatInt(revision, 10)
}

// Start initializes only the marketplace. Failures leave the rest of the
// gateway operational. Storage is never contacted on the startup path.
func (s *Service) Start() func() {
	if !s.Available() {
		return func() {}
	}
	if err := model.EnsureCodeyMarketHead(); err != nil {
		s.Cfg.Enabled = false
		common.SysError(common.LogText("CodeY market head initialization failed"))
		return func() {}
	}
	if !common.IsMasterNode || !s.Cfg.BackgroundResigner {
		return func() {}
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		ticker := time.NewTicker(10 * time.Minute)
		defer ticker.Stop()
		for {
			s.maintain(ctx)
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
	return func() { cancel(); <-done }
}

func (s *Service) maintain(ctx context.Context) {
	head, err := model.GetCodeyMarketHead(nil)
	if err != nil {
		return
	}
	if head.CatalogRevision > 0 {
		var row model.CodeyMarketSnapshot
		if model.DB.Select("expires_at").Where("revision = ?", head.CatalogRevision).First(&row).Error == nil && row.ExpiresAt-Now().Unix() <= min(int64(s.Cfg.SnapshotValidityHrs)*1200, 86400) {
			_, _ = s.ReSign(Actor{})
		}
	}
	// Only remove replaced or published staging objects, never the active
	// draft. Immutable release objects and catalog history are retained.
	var stale []model.CodeyMarketAsset
	if model.DB.Where("status = ? AND expires_at > 0 AND expires_at < ?", model.CodeyMarketAssetStatusUnreferenced, Now().Unix()).Limit(50).Find(&stale).Error != nil {
		return
	}
	for _, a := range stale {
		if ctx.Err() != nil {
			return
		}
		if a.UploadId == "" || a.ObjectKey != s.stagedKey(a.UploadId) {
			continue
		}
		timeout, cancel := context.WithTimeout(ctx, 5*time.Second)
		err := s.Store.Delete(timeout, a.ObjectKey)
		cancel()
		if err == nil {
			model.DB.Where("id = ? AND status = ?", a.Id, model.CodeyMarketAssetStatusUnreferenced).Delete(&model.CodeyMarketAsset{})
		}
	}
}

func (s *Service) Health(ctx context.Context) map[string]any {
	status := map[string]any{"enabled": s.Cfg.Enabled, "available": s.Available(), "lastFailureStage": s.LastFailure(), "signerConfigured": s.Signer != nil, "storageConfigured": s.Store != nil}
	if !s.Available() {
		return status
	}
	status["bucketOk"] = objectstore.Check(ctx, s.Store) == nil
	var count int64
	if model.DB.Model(&model.CodeyMarketAsset{}).Where("status = ?", model.CodeyMarketAssetStatusStaging).Count(&count).Error == nil {
		status["stagingCount"] = count
	}
	head, err := model.GetCodeyMarketHead(nil)
	if err != nil {
		return status
	}
	status["catalogRevision"] = revisionString(head.CatalogRevision)
	status["curationRevision"] = head.CatalogRevision
	var row model.CodeyMarketSnapshot
	if head.CatalogRevision > 0 && model.DB.Select("issued_at", "expires_at").Where("revision = ?", head.CatalogRevision).First(&row).Error == nil {
		status["expiresAt"] = rfc3339Unix(row.ExpiresAt)
		status["lastPublishedAt"] = rfc3339Unix(row.IssuedAt)
		status["validitySeconds"] = row.ExpiresAt - Now().Unix()
	}
	return status
}
