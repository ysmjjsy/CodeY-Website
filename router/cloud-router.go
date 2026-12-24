package router

import (
	"net/http"

	"github.com/QuantumNous/new-api/controller"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/service/authz"
	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
)

// RegisterCloudResourceRoutes registers /api/desktop/auth and /api/cloud. It
// must be called before SetApiRouter attaches the global API limiter: cloud
// management, desktop authorization and the interactive exec/files/screen
// calls run in dedicated buckets and never consume the global API budget.
func RegisterCloudResourceRoutes(api *gin.RouterGroup) {
	base := api.Group("", gzip.Gzip(gzip.DefaultCompression), middleware.AccessTokenAudit(), middleware.BodyStorageCleanup())
	registerDesktopAuthRoutes(base)
	registerCloudUserRoutes(base)
	registerCloudAdminRoutes(base)
}

// registerDesktopAuthRoutes serves the desktop browser sign-in (§5.3). Start
// and poll are anonymous and rate limited per IP; approving, denying and
// looking a code up require a browser sign-in session (personal access tokens
// are rejected by the session rule declared in access_token_routes.go).
func registerDesktopAuthRoutes(base *gin.RouterGroup) {
	group := base.Group("/desktop/auth", middleware.DisableCache())
	group.POST("/start", middleware.CloudDesktopAuthStartRateLimit(), controller.StartDesktopAuth)
	group.POST("/poll", middleware.CloudDesktopAuthPollRateLimit(), controller.PollDesktopAuth)

	user := group.Group("", middleware.UserAuth(), middleware.CloudAPIRateLimit(), middleware.SessionCookieOriginGuard())
	user.POST("/pending", controller.DesktopAuthPending)
	user.POST("/approve", controller.ApproveDesktopAuth)
	user.POST("/deny", controller.DenyDesktopAuth)
}

func registerCloudUserRoutes(base *gin.RouterGroup) {
	cloud := base.Group("/cloud", middleware.DisableCache())
	cloud.GET("/public/plans", controller.GetCloudPublicPlans)

	user := cloud.Group("", middleware.UserAuth(), middleware.CloudAPIRateLimit())
	user.GET("/plans", controller.GetCloudPlans)
	user.GET("/orders", controller.GetCloudOrders)
	user.GET("/instances", controller.GetCloudInstances)
	user.GET("/instances/:id", controller.GetCloudInstance)

	// No SessionCookieOriginGuard here or on the admin surface: every cloud
	// endpoint is a bearer-token API (the dashboard access token in the
	// Authorization header, including the desktop client and kernel plugin),
	// so there is no ambient browser credential to forge. The guard guards
	// only the cookie-bearing refresh/logout and the browser-only desktop
	// authorization routes.
	write := user.Group("")
	write.POST("/orders", controller.PurchaseCloudResource)
	write.POST("/orders/:id/cancel", controller.CancelCloudOrder)
	write.POST("/instances/:id/start", controller.StartCloudInstance)
	write.POST("/instances/:id/stop", controller.StopCloudInstance)
	write.POST("/instances/:id/restart", controller.RestartCloudInstance)
	write.POST("/instances/:id/reset", controller.ResetCloudInstance)
	write.POST("/instances/:id/renew", controller.RenewCloudInstance)
	write.PATCH("/instances/:id", controller.RenameCloudInstance)
	write.DELETE("/instances/:id", controller.DeleteCloudInstance)
	write.POST("/instances/:id/desktop-url", controller.CreateCloudInstanceDesktopUrl)

	// Interactive desktop operations: exec, files and screen each have their
	// own per-user bucket and do not run through the general cloud bucket.
	ops := cloud.Group("/instances/:id", middleware.UserAuth())
	ops.POST("/exec", middleware.CloudOperationRateLimit("exec"), controller.CloudInstanceExec)
	ops.GET("/files", middleware.CloudOperationRateLimit("files"), controller.CloudInstanceFiles)
	ops.PUT("/files", middleware.CloudOperationRateLimit("files"), controller.CloudInstanceWriteFile)
	ops.POST("/screen", middleware.CloudOperationRateLimit("screen"), controller.CloudInstanceScreen)
}

func registerCloudAdminRoutes(base *gin.RouterGroup) {
	admin := base.Group("/cloud/admin", middleware.AdminAuth(), middleware.CloudAPIRateLimit())
	for _, route := range []permissionRoute{
		{http.MethodGet, "/images", authz.CloudAdminRead, controller.AdminListCloudImages},
		{http.MethodGet, "/plans", authz.CloudAdminRead, controller.AdminListCloudPlans},
		{http.MethodGet, "/plans/:id", authz.CloudAdminRead, controller.AdminGetCloudPlan},
		{http.MethodPost, "/plans", authz.CloudAdminOperate, controller.AdminCreateCloudPlan},
		{http.MethodPut, "/plans/:id", authz.CloudAdminOperate, controller.AdminUpdateCloudPlan},
		{http.MethodPatch, "/plans/:id", authz.CloudAdminOperate, controller.AdminUpdateCloudPlan},
		{http.MethodDelete, "/plans/:id", authz.CloudAdminOperate, controller.AdminDeleteCloudPlan},
		{http.MethodGet, "/orders", authz.CloudAdminRead, controller.AdminListCloudOrders},
		{http.MethodPost, "/orders/:id/approve", authz.CloudAdminReview, controller.AdminApproveCloudOrder},
		{http.MethodPost, "/orders/:id/reject", authz.CloudAdminReview, controller.AdminRejectCloudOrder},
		{http.MethodPost, "/orders/:id/refund", authz.CloudAdminOperate, controller.AdminRefundCloudOrder},
		{http.MethodGet, "/instances", authz.CloudAdminRead, controller.AdminListCloudInstances},
		{http.MethodPost, "/instances/:id/retry", authz.CloudAdminOperate, controller.AdminRetryCloudInstance},
		{http.MethodPost, "/instances/:id/start", authz.CloudAdminOperate, controller.AdminStartCloudInstance},
		{http.MethodPost, "/instances/:id/stop", authz.CloudAdminOperate, controller.AdminStopCloudInstance},
		{http.MethodPost, "/instances/:id/delete", authz.CloudAdminOperate, controller.AdminDeleteCloudInstance},
		{http.MethodGet, "/nodes", authz.CloudAdminRead, controller.AdminListCloudNodes},
		{http.MethodPost, "/nodes", authz.CloudAdminOperate, controller.AdminCreateCloudNode},
		{http.MethodPut, "/nodes/:id", authz.CloudAdminOperate, controller.AdminUpdateCloudNode},
		{http.MethodPatch, "/nodes/:id", authz.CloudAdminOperate, controller.AdminUpdateCloudNode},
		{http.MethodDelete, "/nodes/:id", authz.CloudAdminOperate, controller.AdminDeleteCloudNode},
		{http.MethodGet, "/events", authz.CloudAdminRead, controller.AdminListCloudEvents},
	} {
		handlePermissionRoute(admin, route.method, route.path, route.permission, route.handler)
	}
}
