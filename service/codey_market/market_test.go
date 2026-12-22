package codey_market_test

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"image"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/pkg/objectstore"
	"github.com/QuantumNous/new-api/router"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/service/authz"
	market "github.com/QuantumNous/new-api/service/codey_market"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

const public = "/api/codey/market/v1"
const admin = "/api/codey/admin/market/v1"

var actor = market.Actor{UserId: 1}
var samples = map[string]string{"skill": "skill-summarize-1.0.0.zip", "mcp": "mcp-demo-search-1.0.0.json", "plugin": "plugin-demo-export-1.0.0.tgz"}
var identities = map[string]string{"skill": "summarize", "mcp": "demo-search", "plugin": "codey.market.demo-export"}

func fixture(t *testing.T, path string) []byte {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("contract/v1", path))
	require.NoError(t, err)
	return data
}
func digest(data []byte) string { return fmt.Sprintf("%x", sha256.Sum256(data)) }
func TestContract(t *testing.T) {
	var contract struct {
		Signing struct{ KeyId, PublicKeyBase64 string }
	}
	var envelope struct {
		Data struct{ KeyId, PayloadBase64, SignatureBase64 string }
	}
	require.NoError(t, common.Unmarshal(fixture(t, "errors.json"), &contract))
	require.NoError(t, common.Unmarshal(fixture(t, "fixtures/catalog.response.json"), &envelope))
	data := envelope.Data
	require.Equal(t, contract.Signing.KeyId, data.KeyId)
	require.NoError(t, market.VerifyCatalogSignature(contract.Signing.PublicKeyBase64, data.PayloadBase64, data.SignatureBase64))
	raw, err := base64.StdEncoding.DecodeString(data.PayloadBase64)
	require.NoError(t, err)
	assert.Equal(t, fixture(t, "fixtures/catalog.snapshot.json"), raw)
	raw[0] ^= 1
	assert.Error(t, market.VerifyCatalogSignature(contract.Signing.PublicKeyBase64, base64.StdEncoding.EncodeToString(raw), data.SignatureBase64))
	for kind, name := range samples {
		t.Run(kind, func(t *testing.T) {
			body := fixture(t, "packages/"+name)
			var manifest market.Manifest
			require.NoError(t, common.Unmarshal(fixture(t, "fixtures/manifest."+kind+".json"), &manifest))
			require.NotNil(t, manifest.Payload)
			assert.Equal(t, manifest.Payload.Sha256, digest(body))
			assert.Equal(t, manifest.Payload.SizeBytes, int64(len(body)))
			report := market.ValidatePayload(kind, bytes.NewReader(body), int64(len(body)))
			assert.True(t, report.Valid, "%v", report.Errors)
		})
	}
}

func TestInvalidPackages(t *testing.T) {
	for _, name := range []string{"skill-missing-md.zip", "skill-slip.zip", "skill-symlink.zip", "plugin-slip.tgz", "mcp-secret-value.json"} {
		kind, _, _ := strings.Cut(name, "-")
		body := fixture(t, "packages/invalid/"+name)
		report := market.ValidatePayload(kind, bytes.NewReader(body), int64(len(body)))
		assert.False(t, report.Valid, name)
		assert.NotEmpty(t, report.Errors, name)
	}
	for _, tc := range []struct {
		path string
		mode os.FileMode
	}{{"../SKILL.md", 0644}, {"a/../b", 0644}, {"/etc/file", 0644}, {"link", os.ModeSymlink | 0777}, {"skill.md", 0644}, {"SKILL.md", 0644}, {"nested/SKILL.md", 0644}, {"skill.md/file.txt", 0644}} {
		var buf bytes.Buffer
		zw := zip.NewWriter(&buf)
		doc, err := zw.Create("SKILL.md")
		require.NoError(t, err)
		_, err = io.WriteString(doc, "---\nname: summarize\n---\nHello")
		require.NoError(t, err)
		header := &zip.FileHeader{Name: tc.path}
		header.SetMode(tc.mode)
		_, err = zw.CreateHeader(header)
		require.NoError(t, err)
		require.NoError(t, zw.Close())
		report := market.ValidatePayload("skill", bytes.NewReader(buf.Bytes()), int64(buf.Len()))
		assert.False(t, report.Valid, tc.path)
	}
	for _, tc := range []struct {
		flag      byte
		js, extra string
		warn      string
	}{{tar.TypeLink, "", "", ""},
		{tar.TypeSymlink, "", "", ""},
		{tar.TypeChar, "", "", ""},
		{tar.TypeReg, "\x7fELF", "", "native-sidecar"},
		{tar.TypeReg, "ok", `,"scripts":{"postinstall":"never-run"}`, "lifecycle-script"},
	} {
		var buf bytes.Buffer
		gz := gzip.NewWriter(&buf)
		tw := tar.NewWriter(gz)
		pkg := `{"name":"demo","version":"1.0.0","codey":{"id":"demo.plugin","host":"index.js"}` + tc.extra + `}`
		require.NoError(t, tw.WriteHeader(&tar.Header{Name: "package/package.json", Size: int64(len(pkg)), Mode: 0644}))
		_, err := io.WriteString(tw, pkg)
		require.NoError(t, err)
		require.NoError(t, tw.WriteHeader(&tar.Header{Name: "package/index.js", Mode: 0644, Typeflag: tc.flag, Size: int64(len(tc.js))}))
		if tc.js != "" {
			_, err = io.WriteString(tw, tc.js)
			require.NoError(t, err)
		}
		require.NoError(t, tw.Close())
		require.NoError(t, gz.Close())
		report := market.ValidatePayload("plugin", bytes.NewReader(buf.Bytes()), int64(buf.Len()))
		if tc.warn == "" {
			assert.False(t, report.Valid)
			continue
		}
		assert.True(t, report.Valid, "%v", report.Errors)
		found := false
		for _, item := range report.Warnings {
			if item.Code == tc.warn {
				found = true
			}
		}
		assert.True(t, found, "expected %s warning, got %v", tc.warn, report.Warnings)
	}
	for _, host := range []string{"localhost", "127.0.0.1", "169.254.169.254", "10.0.0.1", "[::1]", "[::ffff:192.168.1.1]", "service.local", "service.internal", "2130706433"} {
		raw := `{"name":"demo","transport":"http","url":"https://` + host + `","authMethod":"header"}`
		report := market.ValidatePayload("mcp", strings.NewReader(raw), int64(len(raw)))
		assert.True(t, report.Valid, "%s: %v", host, report.Errors)
		require.NotEmpty(t, report.Warnings, host)
		assert.Equal(t, "internal-url", report.Warnings[0].Code)
	}
	for _, host := range []string{"user:forbidden@example.org", "example.org/?token=forbidden", "example.org/\",\"env\":{\"API_KEY\":\"forbidden\"},\"x\":\""} {
		raw := `{"name":"demo","transport":"http","url":"https://` + host + `","authMethod":"header"}`
		report := market.ValidatePayload("mcp", strings.NewReader(raw), int64(len(raw)))
		assert.False(t, report.Valid)
		data, err := common.Marshal(report)
		require.NoError(t, err)
		assert.NotContains(t, string(data), "forbidden")
	}
	shadowed := `{"name":"demo","transport":"http","url":"https://example.org/?token=forbidden","url":"https://example.org/","authMethod":"header"}`
	report := market.ValidatePayload("mcp", strings.NewReader(shadowed), int64(len(shadowed)))
	require.False(t, report.Valid)
	assert.Empty(t, report.Extracted)
	for _, tc := range []struct {
		version    string
		normalized string
	}{
		{"v1.2.3", "1.2.3"},
		{"1.2", "1.2.0"},
		{"2", "2.0.0"},
		{"1.02.3", "1.2.3"},
		{"1.2.3-beta.1", ""},
		{"1.2.3+build", ""},
	} {
		var buf bytes.Buffer
		gz := gzip.NewWriter(&buf)
		tw := tar.NewWriter(gz)
		pkg := `{"name":"demo","version":"` + tc.version + `","codey":{"id":"demo.plugin","host":"index.js"}}`
		require.NoError(t, tw.WriteHeader(&tar.Header{Name: "package/package.json", Size: int64(len(pkg)), Mode: 0644}))
		_, err := io.WriteString(tw, pkg)
		require.NoError(t, err)
		require.NoError(t, tw.WriteHeader(&tar.Header{Name: "package/index.js", Mode: 0644, Size: 2}))
		_, err = io.WriteString(tw, "ok")
		require.NoError(t, err)
		require.NoError(t, tw.Close())
		require.NoError(t, gz.Close())
		report := market.ValidatePayload("plugin", bytes.NewReader(buf.Bytes()), int64(buf.Len()))
		if tc.normalized == "" {
			assert.False(t, report.Valid, tc.version)
			continue
		}
		assert.True(t, report.Valid, "%s: %v", tc.version, report.Errors)
		assert.Equal(t, tc.normalized, report.Extracted["pluginVersion"], tc.version)
	}
	broken := fixture(t, "packages/"+samples["plugin"])
	broken[len(broken)-1] ^= 1
	assert.False(t, market.ValidatePayload("plugin", bytes.NewReader(broken), int64(len(broken))).Valid)
	assert.False(t, market.ValidatePayload("skill", bytes.NewReader(nil), market.LimitSkillBytes+1).Valid)
}

type memoryStore struct {
	mu   sync.Mutex
	data map[string][]byte
	fail bool
}

func (s *memoryStore) Put(_ context.Context, k string, r io.Reader, _ string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.fail {
		return errors.New("unavailable")
	}
	if _, ok := s.data[k]; ok {
		return objectstore.ErrObjectExists
	}
	b, err := io.ReadAll(r)
	s.data[k] = b
	return err
}
func (s *memoryStore) Get(_ context.Context, k string) (io.ReadCloser, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, ok := s.data[k]
	if !ok {
		return nil, objectstore.ErrObjectNotFound
	}
	return io.NopCloser(bytes.NewReader(b)), nil
}
func (s *memoryStore) Head(_ context.Context, k string) (objectstore.ObjectMeta, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	b, ok := s.data[k]
	return objectstore.ObjectMeta{Exists: ok, SizeBytes: int64(len(b))}, nil
}
func (s *memoryStore) Delete(_ context.Context, k string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.data, k)
	return nil
}
func (s *memoryStore) List(_ context.Context, prefix string, max int) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var keys []string
	for k := range s.data {
		if strings.HasPrefix(k, prefix) && len(keys) < max {
			keys = append(keys, k)
		}
	}
	return keys, nil
}
func (s *memoryStore) CanPresign() bool { return true }
func (s *memoryStore) PresignGet(_ context.Context, k string, _ time.Duration) (string, error) {
	return "http://localhost:18333/" + k, nil
}

type brokenSigner struct{ market.Signer }

func (b brokenSigner) Sign([]byte) (string, error) { return "", errors.New("signer unavailable") }

func localConfig() market.Config {
	return market.Config{Enabled: true, SigningKeyId: market.DefaultSigningKeyId, AllowTestSigningKey: true, SnapshotValidityHrs: 168, PresignSeconds: 300}
}
func newMarket(t *testing.T) *market.Service {
	t.Helper()
	s := market.New(localConfig(), &memoryStore{data: map[string][]byte{}})
	t.Cleanup(s.Start())
	require.True(t, s.Available())
	return s
}
func setDB(t *testing.T, db *gorm.DB) {
	t.Helper()
	prev, master, redis, kind := model.DB, common.IsMasterNode, common.RedisEnabled, common.MainDatabaseType()
	model.DB = db
	common.IsMasterNode = true
	common.RedisEnabled = false
	common.SetMainDatabaseType(common.DatabaseType(db.Dialector.Name()))
	sql, err := db.DB()
	require.NoError(t, err)
	if db.Dialector.Name() == "sqlite" {
		sql.SetMaxOpenConns(1)
	}
	t.Cleanup(func() {
		model.DB = prev
		common.IsMasterNode = master
		common.RedisEnabled = redis
		common.SetMainDatabaseType(kind)
		_ = sql.Close()
	})
}
func marketDB(t *testing.T) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(filepath.Join(t.TempDir(), "market.db")), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	require.NoError(t, err)
	setDB(t, db)
	require.NoError(t, db.AutoMigrate(&model.CodeyMarketExtension{}, &model.CodeyMarketRelease{}, &model.CodeyMarketHead{}, &model.CodeyMarketSnapshot{}, &model.CodeyMarketAsset{}, &model.CodeyMarketCategory{}, &model.CodeyMarketCategoryLink{}, &model.CodeyMarketAction{}))
}
func extension(kind string) market.ExtensionInput {
	text := market.LocalizedText{"en": "Demo " + kind, "zh-CN": "示例"}
	return market.ExtensionInput{Kind: kind, Slug: "demo-" + kind, RuntimeKey: identities[kind], DisplayName: text, Summary: text, Publisher: text, Description: text, Category: "dev", Icon: "box", Tags: []string{"tools"}}
}
func version(v string) market.ReleaseInput {
	return market.ReleaseInput{Version: v, MinCodeYVersion: "0.1.0", Targets: []string{"macos-arm64"}}
}
func ready(t *testing.T, s *market.Service, e market.ExtensionView, v string) market.ReleaseView {
	t.Helper()
	r, err := s.CreateRelease(actor, e.ExtensionId, version(v))
	require.Nil(t, err)
	raw := fixture(t, "packages/"+samples[e.Kind])
	r, err = s.UploadPayload(actor, r.ReleaseId, bytes.NewReader(raw), e.Kind == "mcp")
	require.Nil(t, err)
	require.Equal(t, "ready", r.Status)
	assert.Equal(t, digest(raw), r.PayloadSha256)
	r, err = s.SubmitRelease(actor, r.ReleaseId, r.EditRevision)
	require.Nil(t, err)
	r, err = s.ApproveRelease(actor, r.ReleaseId, market.ReviewInput{ExpectedRevision: r.EditRevision})
	require.Nil(t, err)
	require.Equal(t, "approved", r.Status)
	return r
}
func engine(s *market.Service) *gin.Engine {
	gin.SetMode(gin.TestMode)
	app := gin.New()
	router.RegisterCodeyMarketRoutes(app.Group("/api"), s)
	return app
}
func request(app *gin.Engine, method, path, token string, body io.Reader, headers map[string]string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, body)
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	for k, v := range headers {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	app.ServeHTTP(w, r)
	return w
}
func TestDisabled(t *testing.T) {
	t.Setenv(market.EnvEnabled, "false")
	s := market.New(market.LoadConfigFromEnv(), &memoryStore{})
	require.Nil(t, s.Store)
	app := engine(s)
	for _, path := range []string{public + "/catalog", admin + "/status"} {
		w := request(app, "GET", path, "irrelevant", nil, nil)
		assert.Equal(t, 503, w.Code)
		assert.Contains(t, w.Body.String(), market.ErrCodeMarketOffline)
	}
	t.Setenv(market.EnvEnabled, "true")
	t.Setenv(market.EnvSigningPrivateKey, market.TestSigningSeedBase64)
	t.Setenv(market.EnvAllowTestSigningKey, "false")
	s = market.New(market.LoadConfigFromEnv(), nil)
	require.False(t, s.Available())
	require.Nil(t, s.Store)
	require.Nil(t, s.Signer)
	s.Start()()
}

func TestMarketRequiresSigningEndpoint(t *testing.T) {
	client, err := objectstore.New(objectstore.Config{
		Endpoint: "https://storage.example.org", Region: "us-east-1", Bucket: "private",
		AccessKey: "test", SecretKey: "test", PathStyle: true,
	})
	require.NoError(t, err)
	require.NotNil(t, client.Namespace("avatars"))
	assert.False(t, market.New(localConfig(), client.Namespace("market")).Available())
}

func TestBundledImport(t *testing.T) {
	marketDB(t)
	s := newMarket(t)
	entry := market.BundledEntry{ExtensionInput: extension("plugin"), ReleaseInput: version("1.0.0"), PluginId: "codey.browser"}
	entry.RuntimeKey = entry.PluginId
	input := market.BundledImport{Entries: []market.BundledEntry{entry}}
	result, err := s.ImportBundled(actor, input)
	require.Nil(t, err)
	assert.Equal(t, 1, result["created"])
	result, err = s.ImportBundled(actor, input)
	require.Nil(t, err)
	assert.Equal(t, 1, result["unchanged"])
	assert.Equal(t, int64(1), s.CurrentRevision())
	detail, err := s.GetPublicExtension(entry.Slug)
	require.Nil(t, err)
	releases := detail["releases"].([]market.SnapshotRelease)
	require.Len(t, releases, 1)
	assert.Nil(t, releases[0].Payload)
	_, err = s.PresignDownload(t.Context(), releases[0].ReleaseId)
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeReleaseUnavailable, err.Code)
	_, err = s.CreateRelease(actor, entry.PluginId, version("2.0.0"))
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeInvalidRequest, err.Code)
	nonBundled := extension("plugin")
	nonBundled.Slug = "other-plugin"
	nonBundled.RuntimeKey = entry.PluginId
	_, err = s.CreateExtension(actor, nonBundled)
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeIdentityConflict, err.Code)
	nonBundled.RuntimeKey = identities["plugin"]
	e, err := s.CreateExtension(actor, nonBundled)
	require.Nil(t, err)
	r, err := s.CreateRelease(actor, e.ExtensionId, version("1.0.0"))
	require.Nil(t, err)
	_, err = s.UploadPayload(actor, r.ReleaseId, bytes.NewReader(fixture(t, "packages/invalid/plugin-bundled-id.tgz")), false)
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeIdentityConflict, err.Code)
}

func TestMarketLifecycle(t *testing.T) {
	marketDB(t)
	s := newMarket(t)
	app := engine(s)
	for _, kind := range []string{"skill", "plugin", "mcp"} {
		t.Run(kind, func(t *testing.T) {
			e, err := s.CreateExtension(actor, extension(kind))
			require.Nil(t, err)
			r := ready(t, s, e, "1.0.0")
			_, err = s.CreateRelease(actor, e.ExtensionId, version("1.0.0"))
			require.NotNil(t, err)
			assert.Equal(t, market.ErrCodeIdentityConflict, err.Code)
			first, err := s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, kind)
			require.Nil(t, err)
			require.Equal(t, "published", first.Status)
			again, err := s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, kind)
			require.Nil(t, err)
			assert.Equal(t, first, again)
			_, err = s.PublishRelease(actor, r.ReleaseId, market.PublishInput{ExpectedRevision: &r.EditRevision}, kind)
			require.NotNil(t, err)
			assert.Equal(t, market.ErrCodeRevisionConflict, err.Code)
			detail, err := s.GetPublicExtension(e.Slug)
			require.Nil(t, err)
			rels := detail["releases"].([]market.SnapshotRelease)
			require.Len(t, rels, 1)
			require.NotNil(t, rels[0].Payload)
			assert.Equal(t, r.PayloadSha256, rels[0].Payload.Sha256)
			w := request(app, "GET", public+"/releases/"+r.ReleaseId+"/manifest", "", nil, nil)
			require.Equal(t, 200, w.Code)
			assert.Equal(t, rels[0].ManifestSha256, digest(w.Body.Bytes()))
			var manifest market.Manifest
			require.NoError(t, common.Unmarshal(w.Body.Bytes(), &manifest))
			assert.Equal(t, rels[0].Payload, manifest.Payload)
		})
	}
	w := request(app, "GET", public+"/catalog", "", nil, nil)
	require.Equal(t, 200, w.Code)
	tag := w.Header().Get("ETag")
	require.NotEmpty(t, tag)
	var resp struct {
		Data struct{ PayloadBase64, SignatureBase64 string }
	}
	require.NoError(t, common.Unmarshal(w.Body.Bytes(), &resp))
	require.NoError(t, market.VerifyCatalogSignature(s.Signer.PublicKeyBase64(), resp.Data.PayloadBase64, resp.Data.SignatureBase64))
	body, err := base64.StdEncoding.DecodeString(resp.Data.PayloadBase64)
	require.NoError(t, err)
	assert.Equal(t, `"`+digest(body)+`"`, tag)
	w = request(app, "GET", public+"/catalog", "", nil, map[string]string{"Accept-Encoding": "gzip"})
	require.Equal(t, "gzip", w.Header().Get("Content-Encoding"))
	gz, err := gzip.NewReader(w.Body)
	require.NoError(t, err)
	var compressed struct {
		Data struct{ PayloadBase64 string }
	}
	require.NoError(t, common.DecodeJson(gz, &compressed))
	require.NoError(t, gz.Close())
	assert.Equal(t, resp.Data.PayloadBase64, compressed.Data.PayloadBase64)
	w = request(app, "GET", public+"/catalog", "", nil, map[string]string{"If-None-Match": tag, "Accept-Encoding": "gzip"})
	assert.Equal(t, 304, w.Code)
	assert.Empty(t, w.Body.Bytes())
	assert.Equal(t, int64(3), s.CurrentRevision())
	list, merr := s.SearchExtensions("skill", " TOOLS ", "dev", "featured", 1, 20, "3")
	require.Nil(t, merr)
	require.Equal(t, 1, list["total"])
	e := list["items"].([]market.PublicListItem)[0]
	ext, merr := s.GetExtension(e.ExtensionId)
	require.Nil(t, merr)
	newer := ready(t, s, ext, "1.10.0")
	published, merr := s.PublishRelease(actor, newer.ReleaseId, market.PublishInput{}, "newer")
	require.Nil(t, merr)
	featured := true
	curation := market.CurationInput{ExpectedRevision: 4, Items: []market.CurationItem{{ExtensionId: e.ExtensionId, Featured: &featured}}}
	_, merr = s.UpdateCuration(actor, curation, "curate")
	require.Nil(t, merr)
	_, merr = s.UpdateCuration(actor, curation, "curate")
	require.Nil(t, merr)
	assert.Equal(t, int64(5), s.CurrentRevision())
	_, merr = s.SearchExtensions("", "", "", "", 1, 20, "3")
	require.NotNil(t, merr)
	assert.Equal(t, market.ErrCodeRevisionConflict, merr.Code)
	ext, merr = s.GetExtension(e.ExtensionId)
	require.Nil(t, merr)
	ext, merr = s.SetListed(actor, e.ExtensionId, ext.EditRevision, false)
	require.Nil(t, merr)
	_, merr = s.PresignDownload(t.Context(), newer.ReleaseId)
	require.NotNil(t, merr)
	assert.Equal(t, 404, merr.Status())
	_, merr = s.SetListed(actor, e.ExtensionId, ext.EditRevision, true)
	require.Nil(t, merr)
	rev := market.RevokeInput{ExpectedRevision: published.EditRevision, ReasonCode: "security", Reason: "withdraw"}
	_, merr = s.RevokeRelease(actor, newer.ReleaseId, rev, "withdraw")
	require.Nil(t, merr)
	_, merr = s.RevokeRelease(actor, newer.ReleaseId, rev, "withdraw")
	require.Nil(t, merr)
	_, merr = s.PresignDownload(t.Context(), newer.ReleaseId)
	require.NotNil(t, merr)
	assert.Equal(t, 410, merr.Status())
	replayed, merr := s.PublishRelease(actor, newer.ReleaseId, market.PublishInput{}, "newer")
	require.Nil(t, merr)
	assert.Equal(t, published, replayed)
	_, merr = s.ReSign(actor)
	require.Nil(t, merr)
	data, _, merr := s.GetCatalogEnvelope()
	require.Nil(t, merr)
	raw, err := base64.StdEncoding.DecodeString(data["payloadBase64"].(string))
	require.NoError(t, err)
	var snap market.Snapshot
	require.NoError(t, common.Unmarshal(raw, &snap))
	require.Len(t, snap.RevokedReleases, 1)
	assert.Equal(t, newer.ReleaseId, snap.RevokedReleases[0].ReleaseId)
	assert.Equal(t, e.ExtensionId, snap.Entries[0].ExtensionId)
	assert.Equal(t, "1.0.0", snap.Entries[0].Releases[0].Version)
}

func TestRevokeOnlyReleaseStopsDistribution(t *testing.T) {
	marketDB(t)
	s := newMarket(t)
	e, err := s.CreateExtension(actor, extension("skill"))
	require.Nil(t, err)
	r := ready(t, s, e, "1.0.0")
	published, err := s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, "only")
	require.Nil(t, err)
	_, err = s.RevokeRelease(actor, r.ReleaseId, market.RevokeInput{ExpectedRevision: published.EditRevision, ReasonCode: "security", Reason: "withdraw"}, "revoke-only")
	require.Nil(t, err)
	ext, err := s.GetExtension(e.ExtensionId)
	require.Nil(t, err)
	assert.Equal(t, "unlisted", ext.Status)
	assert.Empty(t, ext.PublishedReleaseId)
	_, err = s.SetListed(actor, e.ExtensionId, ext.EditRevision, true)
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeReleaseUnavailable, err.Code)
	r2 := ready(t, s, e, "1.0.1")
	rebuilt, err := s.PublishRelease(actor, r2.ReleaseId, market.PublishInput{}, "relaunch")
	require.Nil(t, err)
	assert.Equal(t, "published", rebuilt.Status)
	ext, err = s.GetExtension(e.ExtensionId)
	require.Nil(t, err)
	assert.Equal(t, r2.ReleaseId, ext.PublishedReleaseId)
	ext, err = s.SetListed(actor, e.ExtensionId, ext.EditRevision, true)
	require.Nil(t, err)
	assert.Equal(t, "listed", ext.Status)
}

func TestMarketplaceDatabase(t *testing.T) {
	for _, scenario := range []string{"fresh", "upgrade"} {
		t.Run(scenario, func(t *testing.T) {
			oldPath, oldLog := common.SQLitePath, common.LogDatabaseType()
			common.SQLitePath = filepath.Join(t.TempDir(), "market.db")
			t.Cleanup(func() { common.SQLitePath = oldPath; common.SetLogDatabaseType(oldLog) })
			dsn := os.Getenv("CODEY_MARKET_TEST_" + strings.ToUpper(scenario) + "_DSN")
			var dialector gorm.Dialector = sqlite.Open(common.SQLitePath)
			query := "SELECT sqlite_version()"
			if dsn != "" {
				query = "SELECT version()"
				if strings.HasPrefix(dsn, "postgres://") || strings.HasPrefix(dsn, "postgresql://") {
					dialector = postgres.Open(dsn)
				} else {
					dialector = mysql.Open(dsn)
				}
			}
			db, err := gorm.Open(dialector, &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
			require.NoError(t, err)
			setDB(t, db)
			var dbVersion string
			require.NoError(t, db.Raw(query).Scan(&dbVersion).Error)
			t.Logf("%s %s", db.Dialector.Name(), dbVersion)
			require.False(t, db.Migrator().HasTable(&model.CodeyMarketExtension{}), "requires an isolated database without marketplace tables")
			if scenario == "upgrade" {
				require.NoError(t, db.AutoMigrate(&model.User{}, &model.UserSession{}))
				require.NoError(t, db.Create(&model.User{Username: "before-market", AuthVersion: 1, Group: "default", Status: common.UserStatusEnabled}).Error)
			}
			t.Setenv("SQL_DSN", dsn)
			t.Setenv("LOG_SQL_DSN", "")
			t.Setenv("SQL_MAX_OPEN_CONNS", "5")
			for startup := range 2 {
				require.NoError(t, model.InitDB())
				pool, err := model.DB.DB()
				require.NoError(t, err)
				t.Cleanup(func() { _ = pool.Close() })
				if dsn == "" {
					pool.SetMaxOpenConns(1)
				}
				svc := newMarket(t)
				require.True(t, model.DB.Migrator().HasIndex(&model.CodeyMarketExtension{}, "idx_codey_ext_runtime"))
				require.True(t, model.DB.Migrator().HasIndex(&model.CodeyMarketRelease{}, "idx_codey_rel_ext_version"))
				if scenario == "upgrade" {
					var u model.User
					require.NoError(t, model.DB.Where("username = ?", "before-market").First(&u).Error)
					assert.Equal(t, "default", u.Group)
					require.True(t, model.DB.Migrator().HasIndex(&model.User{}, "Username"))
				}
				if startup == 0 {
					e, merr := svc.CreateExtension(actor, extension("skill"))
					require.Nil(t, merr)
					approved := ready(t, svc, e, "1.0.0")
					concurrentPublish(t, svc, approved)
				} else {
					var count int64
					require.NoError(t, model.DB.Model(&model.CodeyMarketHead{}).Count(&count).Error)
					assert.Equal(t, int64(1), count)
					assert.Equal(t, int64(1), svc.CurrentRevision())
					detail, merr := svc.GetPublicExtension("demo-skill")
					require.Nil(t, merr)
					assert.Equal(t, "1", detail["catalogRevision"])
					_, merr = svc.CreateExtension(actor, extension("skill"))
					require.NotNil(t, merr)
					assert.Equal(t, market.ErrCodeIdentityConflict, merr.Code)
				}
			}
		})
	}
}

func concurrentPublish(t *testing.T, s *market.Service, r market.ReleaseView) {
	t.Helper()
	ch := make(chan *market.MarketError, 2)
	start := make(chan struct{})
	for i := range 2 {
		go func() {
			<-start
			_, err := s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, fmt.Sprintf("publish-%d", i))
			ch <- err
		}()
	}
	close(start)
	success := 0
	for range 2 {
		if err := <-ch; err == nil {
			success++
		} else {
			assert.Equal(t, 409, err.Status(), err.Message)
		}
	}
	assert.Equal(t, 1, success)
	assert.Equal(t, int64(1), s.CurrentRevision())
}

func TestStaleReviewAndStorageFailure(t *testing.T) {
	marketDB(t)
	s := newMarket(t)
	e, err := s.CreateExtension(actor, extension("skill"))
	require.Nil(t, err)
	approved := ready(t, s, e, "1.0.0")
	_, err = s.PatchExtension(actor, e.ExtensionId, market.ExtensionPatch{ExpectedRevision: e.EditRevision})
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeRevisionConflict, err.Code)
	e, err = s.GetExtension(e.ExtensionId)
	require.Nil(t, err)
	icon := "book"
	_, err = s.PatchExtension(actor, e.ExtensionId, market.ExtensionPatch{ExpectedRevision: e.EditRevision, Icon: &icon})
	require.Nil(t, err)
	_, err = s.PublishRelease(actor, approved.ReleaseId, market.PublishInput{}, "stale")
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeReviewStale, err.Code)
	r, err := s.UploadPayload(actor, approved.ReleaseId, bytes.NewReader(fixture(t, "packages/"+samples["skill"])), false)
	require.Nil(t, err)
	assert.Zero(t, r.ApprovedBy)
	_, err = s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, "replaced")
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeReviewStale, err.Code)
	r = ready(t, s, e, "2.0.0")
	store := s.Store.(*memoryStore)
	store.fail = true
	_, err = s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, "retry")
	require.NotNil(t, err)
	assert.Zero(t, s.CurrentRevision())
	store.fail = false
	signer := s.Signer
	s.Signer = brokenSigner{signer}
	_, err = s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, "retry")
	require.NotNil(t, err)
	assert.Zero(t, s.CurrentRevision())
	s.Signer = signer
	_, err = s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, "retry")
	require.Nil(t, err)
	other := extension("plugin")
	other.RuntimeKey = "different.identity"
	e, err = s.CreateExtension(actor, other)
	require.Nil(t, err)
	r, err = s.CreateRelease(actor, e.ExtensionId, version("1.0.0"))
	require.Nil(t, err)
	r, err = s.UploadPayload(actor, r.ReleaseId, bytes.NewReader(fixture(t, "packages/"+samples["plugin"])), false)
	require.NotNil(t, err)
	assert.Equal(t, market.ErrCodeIdentityConflict, err.Code)
	assert.Equal(t, "invalid", r.Status)
}

func TestAdminAndMedia(t *testing.T) {
	marketDB(t)
	s := newMarket(t)
	app := engine(s)
	require.NoError(t, model.DB.AutoMigrate(&model.User{}, &model.UserSession{}, &model.AuthFlow{}, &model.CasbinRule{}, &model.AuthzRole{}))
	require.NoError(t, authz.Init(model.DB))
	secure := common.SessionCookieSecure
	common.SessionCookieSecure = true
	t.Cleanup(func() { common.SessionCookieSecure = secure })
	require.Equal(t, 401, request(app, "GET", admin+"/status", "", nil, nil).Code)
	var root string
	for _, role := range []int{common.RoleCommonUser, common.RoleAdminUser, common.RoleRootUser} {
		user := model.User{Username: fmt.Sprintf("role%d", role), AffCode: fmt.Sprintf("market-%d", role), Status: common.UserStatusEnabled, AuthVersion: 1, Group: "default", Role: role}
		require.NoError(t, model.DB.Create(&user).Error)
		bundle, err := service.CreateLoginSession(user.Id, "password", "127.0.0.1", "market-test")
		require.NoError(t, err)
		w := request(app, "GET", admin+"/status", bundle.AccessToken, nil, nil)
		if role == common.RoleCommonUser {
			assert.Equal(t, 403, w.Code)
			continue
		}
		require.Equal(t, 200, w.Code)
		if role == common.RoleAdminUser {
			assert.True(t, authz.Can(user.Id, role, authz.CodeyMarketEdit))
			assert.True(t, authz.Can(user.Id, role, authz.CodeyMarketReview))
			assert.True(t, authz.Can(user.Id, role, authz.CodeyMarketPublish))
			w = request(app, "POST", admin+"/releases/missing/publish", bundle.AccessToken, strings.NewReader("{}"), map[string]string{"Origin": "http://example.com"})
			assert.NotEqual(t, 403, w.Code)
			w = request(app, "POST", admin+"/releases/missing/revoke", bundle.AccessToken, strings.NewReader("{}"), map[string]string{"Origin": "http://example.com"})
			assert.Equal(t, 403, w.Code)
			require.NoError(t, authz.SetUserPermissions(user.Id, authz.PermissionsMap{authz.ResourceCodeyMarket: {authz.ActionRead: false}}))
			assert.Equal(t, 403, request(app, "GET", admin+"/status", bundle.AccessToken, nil, nil).Code)
			continue
		}
		root = bundle.AccessToken
		assert.True(t, authz.Can(user.Id, role, authz.CodeyMarketRevoke))
	}
	require.NotEmpty(t, root)
	w := request(app, "POST", admin+"/extensions", root, strings.NewReader("{}"), map[string]string{"Origin": "https://other.example"})
	require.Equal(t, 403, w.Code)
	var img bytes.Buffer
	require.NoError(t, png.Encode(&img, image.NewNRGBA(image.Rect(0, 0, 8, 8))))
	raw := append(img.Bytes(), []byte("trailing bytes")...)
	asset, merr := s.UploadMedia(actor, raw)
	require.Nil(t, merr)
	id := asset["assetId"].(string)
	_, merr = s.GetMedia(t.Context(), id)
	require.NotNil(t, merr)
	in := extension("skill")
	in.Screenshots = []string{id}
	data, err := common.Marshal(in)
	require.NoError(t, err)
	headers := map[string]string{"Origin": "http://example.com", "Content-Type": "application/json"}
	w = request(app, "POST", admin+"/extensions", root, bytes.NewReader(data), headers)
	require.Equal(t, 200, w.Code, w.Body.String())
	var created struct {
		Data struct{ Extension market.ExtensionView }
	}
	require.NoError(t, common.Unmarshal(w.Body.Bytes(), &created))
	e := created.Data.Extension
	require.NotEmpty(t, e.ExtensionId)
	r, merr := s.CreateRelease(actor, e.ExtensionId, version("1.0.0"))
	require.Nil(t, merr)
	var buf bytes.Buffer
	form := multipart.NewWriter(&buf)
	file, err := form.CreateFormFile("file", "test.zip")
	require.NoError(t, err)
	_, err = file.Write(fixture(t, "packages/"+samples["skill"]))
	require.NoError(t, err)
	require.NoError(t, form.Close())
	headers["Content-Type"] = form.FormDataContentType()
	w = request(app, "POST", admin+"/releases/"+r.ReleaseId+"/upload", root, &buf, headers)
	require.Equal(t, 200, w.Code, w.Body.String())
	assert.Contains(t, w.Body.String(), `"ready"`)
	headers["Content-Type"] = "application/json"
	headers["Idempotency-Key"] = "media-publication"
	for i, action := range []string{"submit", "approve", "publish"} {
		w = request(app, "POST", admin+"/releases/"+r.ReleaseId+"/"+action, root, strings.NewReader(fmt.Sprintf(`{"expectedRevision":%d}`, i+2)), headers)
		require.Equal(t, 200, w.Code, w.Body.String())
	}
	w = request(app, "GET", public+"/media/"+id, "", nil, nil)
	require.Equal(t, 200, w.Code)
	assert.Equal(t, "nosniff", w.Header().Get("X-Content-Type-Options"))
	assert.NotContains(t, w.Body.String(), "trailing bytes")
	assert.Equal(t, asset["sha256"], digest(w.Body.Bytes()))

	direct := market.DirectPublishRequest{
		Extension: extension("plugin"),
		Release:   market.ReleaseInput{Version: "9.9.9"},
	}
	direct.Extension.Slug = "direct-plugin"
	direct.Extension.RuntimeKey = ""
	payloadJSON, err := common.Marshal(direct)
	require.NoError(t, err)
	var directBody bytes.Buffer
	directForm := multipart.NewWriter(&directBody)
	require.NoError(t, directForm.WriteField("payload", string(payloadJSON)))
	directFile, err := directForm.CreateFormFile("file", "plugin.tgz")
	require.NoError(t, err)
	_, err = directFile.Write(fixture(t, "packages/"+samples["plugin"]))
	require.NoError(t, err)
	require.NoError(t, directForm.Close())
	headers["Content-Type"] = directForm.FormDataContentType()
	w = request(app, "POST", admin+"/direct-publish", root, &directBody, headers)
	require.Equal(t, 200, w.Code, w.Body.String())
	var published struct {
		Data market.DirectPublishResult
	}
	require.NoError(t, common.Unmarshal(w.Body.Bytes(), &published))
	assert.Equal(t, "listed", published.Data.Extension.Status)
	assert.Equal(t, "1.0.0", published.Data.Release.Version)
	assert.Equal(t, "codey.market.demo-export", published.Data.Extension.RuntimeKey)
}

func TestDirectPublish(t *testing.T) {
	marketDB(t)
	s := newMarket(t)
	skillRaw := fixture(t, "packages/"+samples["skill"])
	skillInput := market.ExtensionInput{
		Kind:        "skill",
		DisplayName: market.LocalizedText{"zh-CN": "中文名称"},
		Summary:     market.LocalizedText{"zh-CN": "摘要"},
		Publisher:   market.LocalizedText{"zh-CN": "CodeY 官方"},
		Category:    "writing",
		Icon:        "book",
	}
	result, merr := s.PublishDirect(actor, market.DirectPublishRequest{
		Extension: skillInput,
		Release:   market.ReleaseInput{Version: "1.0.0", Changelog: market.LocalizedText{"zh-CN": "首个版本"}},
	}, bytes.NewReader(skillRaw))
	require.Nil(t, merr)
	assert.Equal(t, "listed", result.Extension.Status)
	assert.Equal(t, "published", result.Release.Status)
	assert.Equal(t, "summarize", result.Extension.RuntimeKey)
	assert.Equal(t, "summarize", result.Extension.Slug)

	detail, merr := s.GetPublicExtension("summarize")
	require.Nil(t, merr)
	ext := detail["extension"].(market.PublicDetail)
	assert.Equal(t, "中文名称", ext.DisplayName["en"])
	assert.Equal(t, "中文名称", ext.DisplayName["zh-CN"])
	assert.Equal(t, "摘要", ext.Summary["en"])
	assert.Equal(t, "CodeY 官方", ext.Publisher["en"])
	releases := detail["releases"].([]market.SnapshotRelease)
	require.Len(t, releases, 1)
	assert.Equal(t, "首个版本", releases[0].Changelog["en"])

	rank, featured := 7, true
	renamed := market.LocalizedText{"zh-CN": "改名"}
	patched, merr := s.PatchExtension(actor, result.Extension.ExtensionId, market.ExtensionPatch{
		ExpectedRevision: result.Extension.EditRevision,
		DisplayName:      &renamed,
		Rank:             &rank,
		Featured:         &featured,
	})
	require.Nil(t, merr)
	assert.Equal(t, 7, patched.Rank)
	assert.True(t, patched.Featured)
	detail, merr = s.GetPublicExtension("summarize")
	require.Nil(t, merr)
	ext = detail["extension"].(market.PublicDetail)
	assert.Equal(t, "改名", ext.DisplayName["en"])
	assert.Equal(t, 7, ext.Rank)
	assert.True(t, ext.Featured)

	unlisted, merr := s.SetListed(actor, result.Extension.ExtensionId, patched.EditRevision, false)
	require.Nil(t, merr)
	assert.Equal(t, "unlisted", unlisted.Status)
	second, merr := s.PublishDirect(actor, market.DirectPublishRequest{
		ExtensionId: result.Extension.ExtensionId,
		Release:     market.ReleaseInput{Version: "2.0.0"},
	}, bytes.NewReader(skillRaw))
	require.Nil(t, merr)
	assert.Equal(t, "listed", second.Extension.Status)
	assert.Equal(t, "2.0.0", second.Release.Version)
	detail, merr = s.GetPublicExtension("summarize")
	require.Nil(t, merr)
	assert.Len(t, detail["releases"].([]market.SnapshotRelease), 2)
	listed, merr := s.ListExtensions("skill", "", "summarize", 1, 10)
	require.Nil(t, merr)
	listItems := listed["items"].([]market.ExtensionView)
	require.Len(t, listItems, 1)
	assert.Equal(t, "2.0.0", listItems[0].LatestVersion)

	mcpInput := extension("mcp")
	mcpInput.Slug = "direct-mcp"
	mcpResult, merr := s.PublishDirect(actor, market.DirectPublishRequest{
		Extension: mcpInput,
		Release:   market.ReleaseInput{Version: "1.0.0"},
	}, bytes.NewReader(fixture(t, "packages/"+samples["mcp"])))
	require.Nil(t, merr)
	assert.Equal(t, "published", mcpResult.Release.Status)
	assert.Equal(t, "demo-search", mcpResult.Extension.RuntimeKey)

	privateRaw := []byte(`{"name":"private-service","transport":"http","url":"https://10.0.0.8/mcp","authMethod":"header"}`)
	privateInput := extension("mcp")
	privateInput.Slug = "private-mcp"
	privateInput.RuntimeKey = ""
	privateResult, merr := s.PublishDirect(actor, market.DirectPublishRequest{
		Extension: privateInput,
		Release:   market.ReleaseInput{Version: "1.0.0"},
	}, bytes.NewReader(privateRaw))
	require.Nil(t, merr)
	assert.Equal(t, "published", privateResult.Release.Status)
	assert.Equal(t, "private-service", privateResult.Extension.RuntimeKey)
	require.NotNil(t, privateResult.Release.Validation)
	require.NotEmpty(t, privateResult.Release.Validation.Warnings)
	assert.Equal(t, "internal-url", privateResult.Release.Validation.Warnings[0].Code)

	badInput := skillInput
	badInput.Slug = "bad-skill"
	_, merr = s.PublishDirect(actor, market.DirectPublishRequest{
		Extension: badInput,
		Release:   market.ReleaseInput{Version: "1.0.0"},
	}, bytes.NewReader(fixture(t, "packages/"+samples["plugin"])))
	require.NotNil(t, merr)
	assert.Equal(t, market.ErrCodeInvalidPackage, merr.Code)
	var count int64
	require.NoError(t, model.DB.Model(&model.CodeyMarketExtension{}).Where("slug = ?", "bad-skill").Count(&count).Error)
	assert.Zero(t, count)
}

func TestSeaweedFS(t *testing.T) {
	if os.Getenv("TEST_S3_ENDPOINT") == "" {
		t.Skip("set TEST_S3_ENDPOINT and test credentials to run")
	}
	marketDB(t)
	cfg := objectstore.Config{
		Endpoint: os.Getenv("TEST_S3_ENDPOINT"), PresignEndpoint: os.Getenv("TEST_S3_PRESIGN_ENDPOINT"),
		Region: "us-east-1", Bucket: os.Getenv("TEST_S3_BUCKET"), PathStyle: true,
		AccessKey: os.Getenv("TEST_S3_ACCESS_KEY"), SecretKey: os.Getenv("TEST_S3_SECRET_KEY"),
		Prefix: "tests/" + model.NewCodeyUploadID(),
	}
	client, err := objectstore.New(cfg)
	require.NoError(t, err)
	s := market.New(localConfig(), client.Namespace("market"))
	require.True(t, s.Available())
	t.Cleanup(s.Start())
	ctx, cancel := context.WithTimeout(t.Context(), 60*time.Second)
	defer cancel()
	require.NoError(t, objectstore.Check(ctx, s.Store))
	defer func() {
		keys, err := s.Store.List(ctx, "", 100)
		require.True(t, err == nil)
		for _, key := range keys {
			assert.True(t, s.Store.Delete(ctx, key) == nil)
		}
	}()
	for _, kind := range []string{"skill", "mcp", "plugin"} {
		e, merr := s.CreateExtension(actor, extension(kind))
		require.Nil(t, merr)
		r := ready(t, s, e, "1.0.0")
		r, merr = s.PublishRelease(actor, r.ReleaseId, market.PublishInput{}, kind)
		if merr != nil {
			t.Fatalf("%s: %s", s.LastFailure(), merr.Message)
		}
		info, merr := s.PresignDownload(ctx, r.ReleaseId)
		require.Nil(t, merr)
		parsed, err := url.Parse(info.URL)
		require.True(t, err == nil)
		expected, err := url.Parse(cfg.PresignEndpoint)
		require.True(t, err == nil)
		assert.Equal(t, expected.Host, parsed.Host)
		assert.Equal(t, "300", parsed.Query().Get("X-Amz-Expires"))
		client := &http.Client{Timeout: 10 * time.Second}
		res, err := client.Get(info.URL)
		require.True(t, err == nil)
		data, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
		res.Body.Close()
		require.NoError(t, err)
		require.Equal(t, 200, res.StatusCode)
		assert.Equal(t, info.Sha256, digest(data))
		assert.Equal(t, digest(fixture(t, "packages/"+samples[kind])), digest(data))
		parsed.RawQuery = ""
		res, err = client.Get(parsed.String())
		require.True(t, err == nil)
		res.Body.Close()
		assert.Equal(t, 403, res.StatusCode)
	}
}
