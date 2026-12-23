package constant

// Cloud resource types. Every type maps to one provisioner implementation;
// cloud_computer is the Docker+Webtop desktop.
const CloudResourceTypeCloudComputer = "cloud_computer"

// Cloud resource plan billing types.
const (
	CloudPlanBillingFree = "free"
	CloudPlanBillingPaid = "paid"
)

// Cloud resource plan statuses.
const (
	CloudPlanStatusDraft    = "draft"
	CloudPlanStatusListed   = "listed"
	CloudPlanStatusDelisted = "delisted"
)

// Cloud resource order kinds.
const (
	CloudOrderKindPurchase = "purchase"
	CloudOrderKindRenewal  = "renewal"
)

// Cloud resource order statuses (§6.6 of the cloud design: orders only track
// payment and review, never runtime state).
const (
	CloudOrderStatusPendingReview = "pending_review"
	CloudOrderStatusApproved      = "approved"
	CloudOrderStatusRejected      = "rejected"
	CloudOrderStatusRefunded      = "refunded"
)

// Cloud resource instance statuses. starting/stopping/resetting are
// transitional states a background worker drives; the rest are stable.
const (
	CloudInstanceStatusQueued       = "queued"
	CloudInstanceStatusProvisioning = "provisioning"
	CloudInstanceStatusRunning      = "running"
	CloudInstanceStatusStopped      = "stopped"
	CloudInstanceStatusStarting     = "starting"
	CloudInstanceStatusStopping     = "stopping"
	CloudInstanceStatusRestarting   = "restarting"
	CloudInstanceStatusResetting    = "resetting"
	CloudInstanceStatusExpired      = "expired"
	CloudInstanceStatusDeleting     = "deleting"
	CloudInstanceStatusFailed       = "failed"
	CloudInstanceStatusCanceled     = "canceled"
	CloudInstanceStatusDeleted      = "deleted"
)

// Cloud node statuses.
const (
	CloudNodeStatusEnabled  = "enabled"
	CloudNodeStatusDisabled = "disabled"
)

// Cloud resource event actor types.
const (
	CloudEventActorUser   = "user"
	CloudEventActorAdmin  = "admin"
	CloudEventActorSystem = "system"
)

// Cloud resource event types. Lifecycle events record state transitions;
// the rest record notable operations.
const (
	CloudEventOrderCreated      = "order_created"
	CloudEventOrderApproved     = "order_approved"
	CloudEventOrderRejected     = "order_rejected"
	CloudEventOrderRefunded     = "order_refunded"
	CloudEventOrderCanceled     = "order_canceled"
	CloudEventInstanceCreated   = "instance_created"
	CloudEventProvisionStarted  = "provision_started"
	CloudEventProvisionFailed   = "provision_failed"
	CloudEventRunning           = "running"
	CloudEventStopped           = "stopped"
	CloudEventExpired           = "expired"
	CloudEventDeleted           = "deleted"
	CloudEventRenewed           = "renewed"
	CloudEventRenamed           = "renamed"
	CloudEventReset             = "reset"
	CloudEventReminder3d        = "reminder_3d"
	CloudEventReminder1d        = "reminder_1d"
	CloudEventUnknownContainer  = "unknown_container"
	CloudEventReconcileMismatch = "reconcile_mismatch"
)

// Desktop authorization request statuses (§5.3).
const (
	DesktopAuthStatusPending  = "pending"
	DesktopAuthStatusDenied   = "denied"
	DesktopAuthStatusExpired  = "expired"
	DesktopAuthStatusApproved = "approved"
	DesktopAuthStatusConsumed = "consumed"
)

// Desktop auth request lifetime and the user-facing code alphabet. The
// alphabet drops visually ambiguous characters.
const (
	DesktopAuthRequestTTLSeconds   = 600
	DesktopAuthPollIntervalSeconds = 2
	DesktopAuthUserCodeAlphabet    = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	DesktopAuthUserCodeLength      = 8
)

// Business error codes for cloud resources. They deliberately avoid the
// AUTH_ prefix: the desktop client treats every AUTH_* error as a session
// failure, and a cloud business rejection must never sign the user out.
const (
	CloudErrCodeInsufficientBalance = "CLOUD_INSUFFICIENT_BALANCE"
	CloudErrCodeFreeLimitReached    = "CLOUD_FREE_LIMIT_REACHED"
	CloudErrCodePlanUnavailable     = "CLOUD_PLAN_UNAVAILABLE"
	CloudErrCodeOrderNotCancelable  = "CLOUD_ORDER_NOT_CANCELABLE"
	CloudErrCodeInvalidState        = "CLOUD_INVALID_STATE"
	CloudErrCodeNotFound            = "CLOUD_NOT_FOUND"
	CloudErrCodeNodeOffline         = "CLOUD_NODE_OFFLINE"
	CloudErrCodeDesktopAuthInvalid  = "CLOUD_DESKTOP_AUTH_INVALID"
	CloudErrCodeNotReady            = "CLOUD_NOT_READY"
	CloudErrCodeTimeout             = "CLOUD_TIMEOUT"
)
