package dto

// CloudComputerSpec is the machine configuration of a cloud computer plan as
// exchanged over the API. It mirrors the spec stored in a plan's spec_json.
type CloudComputerSpec struct {
	CPUCores float64 `json:"cpu_cores"`
	MemoryGB float64 `json:"memory_gb"`
	Disk     string  `json:"disk"`
	Image    string  `json:"image"`
}

// CloudPlanView is a cloud resource plan as returned to users and admins.
type CloudPlanView struct {
	Id              int               `json:"id"`
	Name            string            `json:"name"`
	Description     string            `json:"description"`
	Cover           string            `json:"cover"`
	ResourceType    string            `json:"resource_type"`
	Spec            CloudComputerSpec `json:"spec"`
	BillingType     string            `json:"billing_type"`
	PriceQuota      int64             `json:"price_quota"`
	DurationSeconds int64             `json:"duration_seconds"`
	ReviewRequired  bool              `json:"review_required"`
	RetentionDays   int               `json:"retention_days"`
	Status          string            `json:"status"`
	SortOrder       int               `json:"sort_order"`
	CreatedAt       int64             `json:"created_at"`
	UpdatedAt       int64             `json:"updated_at"`
}

// CloudPlanRequest is the admin create/update payload. Every field is
// optional so the same shape serves both PUT (full) and PATCH (partial).
type CloudPlanRequest struct {
	Name            *string            `json:"name"`
	Description     *string            `json:"description"`
	Cover           *string            `json:"cover"`
	ResourceType    *string            `json:"resource_type"`
	Spec            *CloudComputerSpec `json:"spec"`
	BillingType     *string            `json:"billing_type"`
	PriceQuota      *int64             `json:"price_quota"`
	DurationSeconds *int64             `json:"duration_seconds"`
	ReviewRequired  *bool              `json:"review_required"`
	RetentionDays   *int               `json:"retention_days"`
	Status          *string            `json:"status"`
	SortOrder       *int               `json:"sort_order"`
}

// CloudPurchaseRequest places a cloud resource order.
type CloudPurchaseRequest struct {
	PlanId          int    `json:"plan_id"`
	Name            string `json:"name"`
	ClientRequestId string `json:"client_request_id"`
}

// CloudRenewRequest renews a paid cloud computer.
type CloudRenewRequest struct {
	ClientRequestId string `json:"client_request_id"`
}

// CloudRenameRequest changes only the display name of an instance.
type CloudRenameRequest struct {
	Name string `json:"name"`
}

// CloudReviewRequest carries the optional note of an approve/reject decision.
type CloudReviewRequest struct {
	Note string `json:"note"`
}

// CloudRefundRequest carries the optional reason of a manual refund.
type CloudRefundRequest struct {
	Reason string `json:"reason"`
}

// CloudOrderView is a cloud resource order as returned over the API.
type CloudOrderView struct {
	Id              int               `json:"id"`
	TradeNo         string            `json:"trade_no"`
	UserId          int               `json:"user_id"`
	Username        string            `json:"username"`
	PlanId          int               `json:"plan_id"`
	PlanName        string            `json:"plan_name"`
	Spec            CloudComputerSpec `json:"spec"`
	InstanceId      int               `json:"instance_id"`
	Kind            string            `json:"kind"`
	PriceQuota      int64             `json:"price_quota"`
	ClientRequestId string            `json:"client_request_id"`
	Status          string            `json:"status"`
	ReviewerId      int               `json:"reviewer_id"`
	ReviewNote      string            `json:"review_note"`
	ReviewedAt      int64             `json:"reviewed_at"`
	RefundedAt      int64             `json:"refunded_at"`
	CreatedAt       int64             `json:"created_at"`
	UpdatedAt       int64             `json:"updated_at"`
}

// CloudPurchaseResult is the answer to a purchase or renewal: the order and,
// for a purchase that did not need review, the queued instance.
type CloudPurchaseResult struct {
	Order    CloudOrderView     `json:"order"`
	Instance *CloudInstanceView `json:"instance,omitempty"`
}

// CloudInstanceView is a cloud computer instance as returned over the API.
type CloudInstanceView struct {
	Id              int               `json:"id"`
	UserId          int               `json:"user_id"`
	Username        string            `json:"username"`
	OrderId         int               `json:"order_id"`
	PlanId          int               `json:"plan_id"`
	PlanName        string            `json:"plan_name"`
	Spec            CloudComputerSpec `json:"spec"`
	NodeId          int               `json:"node_id"`
	Name            string            `json:"name"`
	IsFree          bool              `json:"is_free"`
	Status          string            `json:"status"`
	FirstRunningAt  int64             `json:"first_running_at"`
	ExpiresAt       int64             `json:"expires_at"`
	DurationSeconds int64             `json:"duration_seconds"`
	RetentionDays   int               `json:"retention_days"`
	PriceQuota      int64             `json:"price_quota"`
	Reminded3dAt    int64             `json:"reminded_3d_at"`
	Reminded1dAt    int64             `json:"reminded_1d_at"`
	Attempts        int               `json:"attempts"`
	NextAttemptAt   int64             `json:"next_attempt_at"`
	LastError       string            `json:"last_error"`
	CreatedAt       int64             `json:"created_at"`
	UpdatedAt       int64             `json:"updated_at"`
}

// CloudNodeRequest is the admin node create/update payload (partial on PATCH).
type CloudNodeRequest struct {
	Name     *string `json:"name"`
	ApiUrl   *string `json:"api_url"`
	Capacity *int    `json:"capacity"`
	Status   *string `json:"status"`
}

// CloudNodeView is a node as returned over the API. The node secret is never
// part of it: it exists only in environment variables.
type CloudNodeView struct {
	Id          int    `json:"id"`
	Name        string `json:"name"`
	ApiUrl      string `json:"api_url"`
	Capacity    int    `json:"capacity"`
	Usage       int64  `json:"usage"`
	Status      string `json:"status"`
	HeartbeatAt int64  `json:"heartbeat_at"`
	Online      bool   `json:"online"`
	CreatedAt   int64  `json:"created_at"`
	UpdatedAt   int64  `json:"updated_at"`
}

// CloudEventView is one audit event. Payload is the decoded JSON object.
type CloudEventView struct {
	Id         int            `json:"id"`
	InstanceId int            `json:"instance_id"`
	OrderId    int            `json:"order_id"`
	Type       string         `json:"type"`
	ActorType  string         `json:"actor_type"`
	ActorId    int            `json:"actor_id"`
	Payload    map[string]any `json:"payload"`
	CreatedAt  int64          `json:"created_at"`
}

// DesktopAuthStartRequest opens a desktop browser-authorization request.
type DesktopAuthStartRequest struct {
	InstallationId string `json:"installation_id"`
	DeviceName     string `json:"device_name"`
}

// DesktopAuthStartResponse is what the desktop polls with and opens in the
// browser.
type DesktopAuthStartResponse struct {
	UserCode  string `json:"user_code"`
	PollToken string `json:"poll_token"`
	VerifyUrl string `json:"verify_url"`
	ExpiresIn int64  `json:"expires_in"`
	Interval  int    `json:"interval"`
}

// DesktopAuthPollRequest polls a browser authorization.
type DesktopAuthPollRequest struct {
	PollToken string `json:"poll_token"`
}

// DesktopAuthCodeRequest carries the user code shown on the authorize page.
type DesktopAuthCodeRequest struct {
	UserCode string `json:"user_code"`
}

// DesktopAuthPendingResponse describes a browser authorization request to the
// signed-in user. Status is pending, approved, consumed, denied or expired so
// the page can tell an already-used code apart from an expired one.
type DesktopAuthPendingResponse struct {
	Status     string `json:"status"`
	DeviceName string `json:"device_name"`
	Ip         string `json:"ip"`
	CreatedAt  int64  `json:"created_at"`
	ExpiresAt  int64  `json:"expires_at"`
}
