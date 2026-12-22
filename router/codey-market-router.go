package router

import (
	"net/http"

	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service/authz"
	market "github.com/QuantumNous/new-api/service/codey_market"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
)

func RegisterCodeyMarketRoutes(api *gin.RouterGroup, service *market.Service) {
	m := controller.CodeyMarket{Service: service}
	compress := gzip.Gzip(gzip.DefaultCompression)
	group := api.Group("", m.Available, func(c *gin.Context) {
		// The gateway gzip writer emits a trailer even on empty 304 responses.
		if c.GetHeader("If-None-Match") == "" {
			compress(c)
		}
	}, middleware.AccessTokenAudit(), middleware.BodyStorageCleanup(), middleware.GlobalAPIRateLimit())
	public := group.Group("/codey/market/v1")
	public.GET("/extensions", m.Search)
	public.GET("/extensions/:slug", m.Detail)
	public.GET("/extensions/:slug/versions", m.Versions)
	public.GET("/catalog", m.Catalog)
	public.GET("/releases/:releaseId/manifest", m.Manifest)
	public.POST("/releases/:releaseId/download", middleware.DownloadRateLimit(), m.Download)
	public.GET("/media/:assetId", m.Media)

	admin := group.Group("/codey/admin/market/v1", middleware.AdminAuth(), middleware.DisableCache())
	for _, route := range []permissionRoute{
		{http.MethodGet, "/status", authz.CodeyMarketRead, m.Status},
		{http.MethodGet, "/audit", authz.CodeyMarketRead, m.Audit},
		{http.MethodGet, "/extensions", authz.CodeyMarketRead, m.List},
		{http.MethodGet, "/extensions/:id", authz.CodeyMarketRead, m.GetExtension},
		{http.MethodGet, "/releases/:id", authz.CodeyMarketRead, m.GetRelease},
		{http.MethodPost, "/extensions", authz.CodeyMarketEdit, m.CreateExtension},
		{http.MethodPost, "/direct-publish", authz.CodeyMarketPublish, m.PublishDirect},
		{http.MethodPatch, "/extensions/:id", authz.CodeyMarketEdit, m.PatchExtension},
		{http.MethodPost, "/extensions/:id/releases", authz.CodeyMarketEdit, m.CreateRelease},
		{http.MethodPost, "/releases/:id/upload", authz.CodeyMarketEdit, m.Upload},
		{http.MethodPost, "/media", authz.CodeyMarketEdit, m.UploadMedia},
		{http.MethodPost, "/releases/:id/submit", authz.CodeyMarketReview, m.Review("submit")},
		{http.MethodPost, "/releases/:id/approve", authz.CodeyMarketReview, m.Review("approve")},
		{http.MethodPost, "/releases/:id/reject", authz.CodeyMarketReview, m.Review("reject")},
		{http.MethodPost, "/releases/:id/publish", authz.CodeyMarketPublish, m.Publish},
		{http.MethodPost, "/extensions/:id/unlist", authz.CodeyMarketPublish, m.SetListed(false)},
		{http.MethodPost, "/extensions/:id/relist", authz.CodeyMarketPublish, m.SetListed(true)},
		{http.MethodPut, "/curation", authz.CodeyMarketPublish, m.Curate},
		{http.MethodPost, "/import/bundled", authz.CodeyMarketPublish, m.Import},
		{http.MethodPost, "/re-sign", authz.CodeyMarketPublish, m.ReSign},
		{http.MethodPost, "/releases/:id/revoke", authz.CodeyMarketRevoke, m.Revoke},
	} {
		var handlers []gin.HandlerFunc
		if route.method != http.MethodGet {
			handlers = append(handlers, middleware.SessionCookieOriginGuard())
		}
		if route.path == "/media" || route.path == "/releases/:id/upload" || route.path == "/direct-publish" {
			handlers = append(handlers, middleware.UploadRateLimit())
		}
		handlePermissionRoute(admin, route.method, route.path, route.permission, append(handlers, route.handler)...)
	}
}
