package controller

import (
	"bytes"
	"context"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	market "github.com/QuantumNous/new-api/service/codey_market"
	"github.com/gin-gonic/gin"
)

type CodeyMarket struct{ Service *market.Service }

func marketResponse(c *gin.Context, data any, err *market.MarketError) {
	if err == nil {
		common.ApiSuccess(c, data)
		return
	}
	fields := err.Data
	if fields == nil {
		fields = map[string]any{}
	}
	id := c.Param("releaseId")
	if id == "" && strings.Contains(c.FullPath(), "/releases/:id") {
		id = c.Param("id")
	}
	if id != "" {
		fields["releaseId"] = id
	}
	common.ApiErrorStatus(c, err.Status(), common.NewMessage(err.Message), gin.H{"code": err.Code, "data": fields})
}

func (m CodeyMarket) Available(c *gin.Context) {
	if !m.Service.Available() {
		marketResponse(c, nil, &market.MarketError{Code: market.ErrCodeMarketOffline, Message: "CodeY market is unavailable"})
		c.Abort()
		return
	}
	c.Next()
}

func marketActor(c *gin.Context) market.Actor { return market.Actor{UserId: c.GetInt("id")} }
func marketPage(c *gin.Context) (int, int) {
	page, _ := strconv.Atoi(c.Query("page"))
	size, _ := strconv.Atoi(c.Query("pageSize"))
	return min(page, 10000000), size
}
func marketBadRequest(c *gin.Context) {
	marketResponse(c, nil, &market.MarketError{Code: market.ErrCodeInvalidRequest, Message: "Invalid market request"})
}
func marketJSON(c *gin.Context, dest any, limit int64) bool {
	raw, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, limit))
	raw = bytes.TrimSpace(raw)
	if err != nil || len(raw) == 0 || raw[0] != '{' || common.Unmarshal(raw, dest) != nil {
		marketBadRequest(c)
		return false
	}
	return true
}
func (m CodeyMarket) Search(c *gin.Context) {
	page, size := marketPage(c)
	data, err := m.Service.SearchExtensions(c.Query("kind"), c.Query("q"), c.Query("category"), c.Query("sort"), page, size, c.Query("revision"))
	marketResponse(c, data, err)
}
func (m CodeyMarket) Detail(c *gin.Context) {
	data, err := m.Service.GetPublicExtension(c.Param("slug"))
	marketResponse(c, data, err)
}
func (m CodeyMarket) Versions(c *gin.Context) {
	data, err := m.Service.GetPublicVersions(c.Param("slug"))
	marketResponse(c, data, err)
}
func marketNotModified(c *gin.Context, etag string) bool {
	c.Header("ETag", etag)
	c.Header("Cache-Control", "public, max-age=0, must-revalidate")
	if common.ETagMatches(c.GetHeader("If-None-Match"), etag) {
		c.Status(http.StatusNotModified)
		return true
	}
	return false
}
func (m CodeyMarket) Catalog(c *gin.Context) {
	data, tag, err := m.Service.GetCatalogEnvelope()
	if err == nil && marketNotModified(c, tag) {
		return
	}
	marketResponse(c, data, err)
}
func (m CodeyMarket) Manifest(c *gin.Context) {
	raw, digest, err := m.Service.ResolveManifest(c.Param("releaseId"))
	if err != nil {
		marketResponse(c, nil, err)
		return
	}
	if !marketNotModified(c, `"`+digest+`"`) {
		c.Data(http.StatusOK, "application/json", raw)
	}
}
func (m CodeyMarket) Download(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	data, err := m.Service.PresignDownload(ctx, c.Param("releaseId"))
	marketResponse(c, data, err)
}
func (m CodeyMarket) Media(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 10*time.Second)
	defer cancel()
	asset, err := m.Service.GetMedia(ctx, c.Param("assetId"))
	if err != nil {
		marketResponse(c, nil, err)
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	if !marketNotModified(c, `"`+asset.Sha256+`"`) {
		c.Data(http.StatusOK, asset.ContentType, asset.Bytes)
	}
}
func (m CodeyMarket) Status(c *gin.Context) {
	marketResponse(c, m.Service.Health(c.Request.Context()), nil)
}
func (m CodeyMarket) Audit(c *gin.Context) {
	page, size := marketPage(c)
	data, err := m.Service.ListAudit(page, size)
	marketResponse(c, data, err)
}
func (m CodeyMarket) List(c *gin.Context) {
	page, size := marketPage(c)
	data, err := m.Service.ListExtensions(c.Query("kind"), c.Query("status"), c.Query("q"), page, size)
	marketResponse(c, data, err)
}
func (m CodeyMarket) GetExtension(c *gin.Context) {
	e, err := m.Service.GetExtension(c.Param("id"))
	marketResponse(c, gin.H{"extension": e, "releases": e.Releases}, err)
}
func (m CodeyMarket) GetRelease(c *gin.Context) {
	r, err := m.Service.GetRelease(c.Param("id"))
	marketResponse(c, gin.H{"release": r}, err)
}
func (m CodeyMarket) CreateExtension(c *gin.Context) {
	var in market.ExtensionInput
	if !marketJSON(c, &in, 1<<20) {
		return
	}
	e, err := m.Service.CreateExtension(marketActor(c), in)
	marketResponse(c, gin.H{"extension": e}, err)
}
func (m CodeyMarket) PatchExtension(c *gin.Context) {
	var in market.ExtensionPatch
	if !marketJSON(c, &in, 1<<20) {
		return
	}
	e, err := m.Service.PatchExtension(marketActor(c), c.Param("id"), in)
	marketResponse(c, gin.H{"extension": e}, err)
}
func (m CodeyMarket) CreateRelease(c *gin.Context) {
	var in market.ReleaseInput
	if !marketJSON(c, &in, 1<<20) {
		return
	}
	r, err := m.Service.CreateRelease(marketActor(c), c.Param("id"), in)
	marketResponse(c, gin.H{"release": r}, err)
}

// Read the file part directly, without ParseMultipartForm's in-memory buffer.
func marketFile(c *gin.Context, limit int64) io.Reader {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, limit+(64<<10))
	reader, err := c.Request.MultipartReader()
	if err != nil {
		marketBadRequest(c)
		return nil
	}
	part, err := reader.NextPart()
	if err != nil || part.FormName() != "file" {
		marketBadRequest(c)
		return nil
	}
	return part
}
func (m CodeyMarket) Upload(c *gin.Context) {
	deadline := http.NewResponseController(c.Writer)
	_ = deadline.SetReadDeadline(time.Now().Add(2 * time.Minute))
	defer deadline.SetReadDeadline(time.Time{})
	var body io.Reader
	template := c.ContentType() == "application/json"
	if template {
		var in struct {
			Template common.RawMessage `json:"mcpTemplate"`
		}
		if !marketJSON(c, &in, market.LimitMCPBytes+1024) {
			return
		}
		if len(in.Template) == 0 {
			marketBadRequest(c)
			return
		}
		body = bytes.NewReader(in.Template)
	} else {
		body = marketFile(c, market.LimitPluginBytes)
		if body == nil {
			return
		}
	}
	r, err := m.Service.UploadPayload(marketActor(c), c.Param("id"), body, template)
	marketResponse(c, gin.H{"release": r}, err)
}
func (m CodeyMarket) UploadMedia(c *gin.Context) {
	body := marketFile(c, market.LimitImageBytes)
	if body == nil {
		return
	}
	raw, err := io.ReadAll(io.LimitReader(body, market.LimitImageBytes+1))
	if err != nil {
		marketBadRequest(c)
		return
	}
	data, merr := m.Service.UploadMedia(marketActor(c), raw)
	marketResponse(c, data, merr)
}

// Spool the package to a temporary file while reading the JSON form fields
// from the same multipart request. The caller owns the returned file.
func marketDirectParts(c *gin.Context, in *market.DirectPublishRequest) (*os.File, bool) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, market.LimitPluginBytes+(2<<20))
	reader, err := c.Request.MultipartReader()
	if err != nil {
		marketBadRequest(c)
		return nil, false
	}
	var file *os.File
	gotPayload := false
	cleanup := func() {
		if file != nil {
			name := file.Name()
			_ = file.Close()
			_ = os.Remove(name)
			file = nil
		}
	}
	fail := func() (*os.File, bool) {
		cleanup()
		marketBadRequest(c)
		return nil, false
	}
	for {
		part, partErr := reader.NextPart()
		if partErr == io.EOF {
			break
		}
		if partErr != nil {
			return fail()
		}
		switch part.FormName() {
		case "payload":
			if gotPayload {
				_ = part.Close()
				continue
			}
			raw, readErr := io.ReadAll(io.LimitReader(part, (1<<20)+1))
			_ = part.Close()
			raw = bytes.TrimSpace(raw)
			if readErr != nil || len(raw) == 0 || len(raw) > 1<<20 || raw[0] != '{' || common.Unmarshal(raw, in) != nil {
				return fail()
			}
			gotPayload = true
		case "file":
			if file != nil {
				_ = part.Close()
				continue
			}
			tmp, createErr := os.CreateTemp("", "codey-direct-upload-*")
			if createErr != nil {
				_ = part.Close()
				marketResponse(c, nil, &market.MarketError{Code: market.ErrCodeMarketOffline, Message: "temporary storage is unavailable"})
				return nil, false
			}
			_, copyErr := io.Copy(tmp, io.LimitReader(part, market.LimitPluginBytes+1))
			_ = part.Close()
			if copyErr != nil {
				_ = tmp.Close()
				_ = os.Remove(tmp.Name())
				return fail()
			}
			file = tmp
		default:
			_ = part.Close()
		}
	}
	if !gotPayload || file == nil {
		return fail()
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return fail()
	}
	return file, true
}

func (m CodeyMarket) PublishDirect(c *gin.Context) {
	deadline := http.NewResponseController(c.Writer)
	_ = deadline.SetReadDeadline(time.Now().Add(2 * time.Minute))
	defer deadline.SetReadDeadline(time.Time{})
	var in market.DirectPublishRequest
	var payload io.Reader
	if c.ContentType() == "application/json" {
		if !marketJSON(c, &in, market.LimitMCPBytes+(1<<20)) {
			return
		}
		payload = bytes.NewReader(in.McpTemplate)
	} else {
		file, ok := marketDirectParts(c, &in)
		if !ok {
			return
		}
		name := file.Name()
		defer func() {
			_ = file.Close()
			_ = os.Remove(name)
		}()
		payload = file
	}
	result, err := m.Service.PublishDirect(marketActor(c), in, payload)
	marketResponse(c, result, err)
}
func (m CodeyMarket) Review(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		var in market.ReviewInput
		if !marketJSON(c, &in, 8192) {
			return
		}
		actor, id := marketActor(c), c.Param("id")
		var r market.ReleaseView
		var err *market.MarketError
		switch action {
		case "submit":
			r, err = m.Service.SubmitRelease(actor, id, in.ExpectedRevision)
		case "approve":
			r, err = m.Service.ApproveRelease(actor, id, in)
		case "reject":
			r, err = m.Service.RejectRelease(actor, id, in)
		default:
			marketBadRequest(c)
			return
		}
		marketResponse(c, gin.H{"release": r}, err)
	}
}
func (m CodeyMarket) Publish(c *gin.Context) {
	var in market.PublishInput
	if !marketJSON(c, &in, 8192) {
		return
	}
	r, err := m.Service.PublishRelease(marketActor(c), c.Param("id"), in, c.GetHeader("Idempotency-Key"))
	marketResponse(c, gin.H{"release": r}, err)
}
func (m CodeyMarket) Revoke(c *gin.Context) {
	var in market.RevokeInput
	if !marketJSON(c, &in, 8192) {
		return
	}
	r, err := m.Service.RevokeRelease(marketActor(c), c.Param("id"), in, c.GetHeader("Idempotency-Key"))
	marketResponse(c, gin.H{"release": r}, err)
}
func (m CodeyMarket) SetListed(listed bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		var in market.ReviewInput
		if !marketJSON(c, &in, 8192) {
			return
		}
		e, err := m.Service.SetListed(marketActor(c), c.Param("id"), in.ExpectedRevision, listed)
		marketResponse(c, gin.H{"extension": e}, err)
	}
}
func (m CodeyMarket) Curate(c *gin.Context) {
	var in market.CurationInput
	if !marketJSON(c, &in, 1<<20) {
		return
	}
	data, err := m.Service.UpdateCuration(marketActor(c), in, c.GetHeader("Idempotency-Key"))
	marketResponse(c, data, err)
}
func (m CodeyMarket) Import(c *gin.Context) {
	var in market.BundledImport
	if !marketJSON(c, &in, market.LimitSnapshotBytes) {
		return
	}
	data, err := m.Service.ImportBundled(marketActor(c), in)
	marketResponse(c, data, err)
}
func (m CodeyMarket) ReSign(c *gin.Context) {
	data, err := m.Service.ReSign(marketActor(c))
	marketResponse(c, data, err)
}
