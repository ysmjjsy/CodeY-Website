package model

import (
	"github.com/QuantumNous/new-api/common"
)

// CloudComputerSpec is the machine configuration of a cloud computer plan,
// stored as JSON text in spec_json. Memory is expressed in GiB because node
// capacity planning and the node agent both treat it as the unit of account.
type CloudComputerSpec struct {
	CPUCores float64 `json:"cpu_cores"`
	MemoryGB float64 `json:"memory_gb"`
	Disk     string  `json:"disk"`
	Image    string  `json:"image"`
}

// CloudResourcePlan is a resource specification an administrator puts on sale.
// Plans are soft-deleted and their content is frozen into every order's
// plan_snapshot, so editing or delisting never rewrites sold instances.
type CloudResourcePlan struct {
	Id              int    `json:"id"`
	Name            string `json:"name" gorm:"type:varchar(128);not null"`
	Description     string `json:"description" gorm:"type:text"`
	Cover           string `json:"cover" gorm:"type:varchar(512)"`
	ResourceType    string `json:"resource_type" gorm:"type:varchar(64);not null;index"`
	SpecJson        string `json:"spec_json" gorm:"type:text"`
	BillingType     string `json:"billing_type" gorm:"type:varchar(16);not null"`
	PriceQuota      int64  `json:"price_quota" gorm:"bigint;not null;default:0"`
	DurationSeconds int64  `json:"duration_seconds" gorm:"bigint;not null;default:0"`
	ReviewRequired  bool   `json:"review_required"`
	RetentionDays   int    `json:"retention_days" gorm:"not null;default:7"`
	Status          string `json:"status" gorm:"type:varchar(16);not null;index"`
	SortOrder       int    `json:"sort_order" gorm:"not null;default:0"`
	DeletedAt       int64  `json:"deleted_at" gorm:"bigint;not null;default:0"`
	CreatedAt       int64  `json:"created_at"`
	UpdatedAt       int64  `json:"updated_at"`
}

func (plan *CloudResourcePlan) TableName() string {
	return "cloud_resource_plans"
}

func (plan *CloudResourcePlan) GetSpec() (*CloudComputerSpec, error) {
	if plan.SpecJson == "" {
		return &CloudComputerSpec{}, nil
	}
	var spec CloudComputerSpec
	if err := common.UnmarshalJsonStr(plan.SpecJson, &spec); err != nil {
		return nil, err
	}
	return &spec, nil
}

// CloudResourceOrder records one purchase or renewal. It only tracks payment
// and review; runtime state belongs to the instance. The unique index on
// (user_id, client_request_id) makes a retried or double-clicked purchase
// idempotent instead of charging twice.
type CloudResourceOrder struct {
	Id              int    `json:"id"`
	TradeNo         string `json:"trade_no" gorm:"uniqueIndex;type:varchar(64);not null"`
	UserId          int    `json:"user_id" gorm:"index;not null;uniqueIndex:uk_cloud_order_client_request,priority:1"`
	PlanId          int    `json:"plan_id" gorm:"index;not null"`
	InstanceId      int    `json:"instance_id" gorm:"index;not null;default:0"`
	Kind            string `json:"kind" gorm:"type:varchar(16);not null"`
	PlanSnapshot    string `json:"-" gorm:"type:text"`
	PriceQuota      int64  `json:"price_quota" gorm:"bigint;not null;default:0"`
	ClientRequestId string `json:"client_request_id" gorm:"type:varchar(64);not null;uniqueIndex:uk_cloud_order_client_request,priority:2"`
	Status          string `json:"status" gorm:"type:varchar(24);index"`
	ReviewerId      int    `json:"reviewer_id" gorm:"not null;default:0"`
	ReviewNote      string `json:"review_note" gorm:"type:text"`
	ReviewedAt      int64  `json:"reviewed_at" gorm:"bigint;not null;default:0"`
	RefundedAt      int64  `json:"refunded_at" gorm:"bigint;not null;default:0"`
	CreatedAt       int64  `json:"created_at"`
	UpdatedAt       int64  `json:"updated_at"`
}

func (order *CloudResourceOrder) TableName() string {
	return "cloud_resource_orders"
}

// GetPlanSnapshot decodes the frozen plan content.
func (order *CloudResourceOrder) GetPlanSnapshot() (*CloudResourcePlan, error) {
	if order.PlanSnapshot == "" {
		return nil, nil
	}
	var plan CloudResourcePlan
	if err := common.UnmarshalJsonStr(order.PlanSnapshot, &plan); err != nil {
		return nil, err
	}
	return &plan, nil
}

// CloudResourceInstance is one cloud computer a user owns. order_id is unique
// so a duplicated approval can never mint two instances for one order.
type CloudResourceInstance struct {
	Id             int    `json:"id"`
	UserId         int    `json:"user_id" gorm:"index:idx_cloud_instance_user_status,priority:1;not null"`
	OrderId        int    `json:"order_id" gorm:"uniqueIndex;not null"`
	PlanId         int    `json:"plan_id" gorm:"index;not null"`
	NodeId         int    `json:"node_id" gorm:"index;not null;default:0"`
	Name           string `json:"name" gorm:"type:varchar(128);not null"`
	IsFree         bool   `json:"is_free"`
	Status         string `json:"status" gorm:"type:varchar(24);index:idx_cloud_instance_user_status,priority:2;index:idx_cloud_instance_status_retry,priority:1"`
	FirstRunningAt int64  `json:"first_running_at" gorm:"bigint;not null;default:0"`
	ExpiresAt      int64  `json:"expires_at" gorm:"bigint;not null;default:0;index"`
	Reminded3dAt   int64  `json:"reminded_3d_at" gorm:"column:reminded_3d_at;bigint;not null;default:0"`
	Reminded1dAt   int64  `json:"reminded_1d_at" gorm:"column:reminded_1d_at;bigint;not null;default:0"`
	Attempts       int    `json:"attempts" gorm:"not null;default:0"`
	NextAttemptAt  int64  `json:"next_attempt_at" gorm:"bigint;not null;default:0;index:idx_cloud_instance_status_retry,priority:2"`
	LastError      string `json:"last_error" gorm:"type:text"`
	CreatedAt      int64  `json:"created_at"`
	UpdatedAt      int64  `json:"updated_at"`
}

func (instance *CloudResourceInstance) TableName() string {
	return "cloud_resource_instances"
}

// CloudNode is one Docker host that runs tenant containers. The node secret
// never appears here: it lives in environment variables on both ends.
type CloudNode struct {
	Id          int    `json:"id"`
	Name        string `json:"name" gorm:"type:varchar(128);not null"`
	ApiUrl      string `json:"api_url" gorm:"type:varchar(512);not null"`
	Capacity    int    `json:"capacity" gorm:"not null;default:0"`
	Status      string `json:"status" gorm:"type:varchar(16);not null;index"`
	HeartbeatAt int64  `json:"heartbeat_at" gorm:"bigint;not null;default:0"`
	CreatedAt   int64  `json:"created_at"`
	UpdatedAt   int64  `json:"updated_at"`
}

func (node *CloudNode) TableName() string {
	return "cloud_nodes"
}

// CloudResourceEvent is the append-only audit trail of everything that
// happened to an order or an instance.
type CloudResourceEvent struct {
	Id         int    `json:"id"`
	InstanceId int    `json:"instance_id" gorm:"index;not null;default:0"`
	OrderId    int    `json:"order_id" gorm:"index;not null;default:0"`
	Type       string `json:"type" gorm:"type:varchar(48);index"`
	ActorType  string `json:"actor_type" gorm:"type:varchar(16)"`
	ActorId    int    `json:"actor_id" gorm:"not null;default:0"`
	Payload    string `json:"payload" gorm:"type:text"`
	CreatedAt  int64  `json:"created_at"`
}

func (event *CloudResourceEvent) TableName() string {
	return "cloud_resource_events"
}
