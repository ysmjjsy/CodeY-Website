package model

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"

	"gorm.io/gorm"
)

// RecordCloudEvent appends one entry to the cloud audit trail. Events are
// observational; a write failure is logged, never fatal to the operation.
func RecordCloudEvent(instanceId, orderId int, eventType, actorType string, actorId int, payload map[string]any) {
	encoded := ""
	if payload != nil {
		if data, err := common.Marshal(payload); err == nil {
			encoded = string(data)
		}
	}
	event := &CloudResourceEvent{
		InstanceId: instanceId,
		OrderId:    orderId,
		Type:       eventType,
		ActorType:  actorType,
		ActorId:    actorId,
		Payload:    encoded,
		CreatedAt:  common.GetTimestamp(),
	}
	if err := DB.Create(event).Error; err != nil {
		common.SysLog(common.LogText("failed to record cloud event %s for instance %d: %s", eventType, instanceId, err.Error()))
	}
}

// RecordCloudEventTx is the transactional variant for transitions that must
// not lose their audit entry when the transaction rolls back.
func RecordCloudEventTx(tx *gorm.DB, instanceId, orderId int, eventType, actorType string, actorId int, payload map[string]any) error {
	encoded := ""
	if payload != nil {
		data, err := common.Marshal(payload)
		if err != nil {
			return err
		}
		encoded = string(data)
	}
	return tx.Create(&CloudResourceEvent{
		InstanceId: instanceId,
		OrderId:    orderId,
		Type:       eventType,
		ActorType:  actorType,
		ActorId:    actorId,
		Payload:    encoded,
		CreatedAt:  common.GetTimestamp(),
	}).Error
}

// --- plan queries ---

func ListCloudPlans(includeUnlisted bool) ([]CloudResourcePlan, error) {
	plans := make([]CloudResourcePlan, 0)
	query := DB.Model(&CloudResourcePlan{}).Where("deleted_at = 0")
	if !includeUnlisted {
		query = query.Where("status = ?", constant.CloudPlanStatusListed)
	}
	err := query.Order("sort_order DESC, id DESC").Find(&plans).Error
	return plans, err
}

func GetCloudResourcePlan(id int) (*CloudResourcePlan, error) {
	var plan CloudResourcePlan
	if err := DB.Where("id = ?", id).First(&plan).Error; err != nil {
		return nil, err
	}
	return &plan, nil
}

// --- order queries ---

func GetCloudResourceOrder(id int) (*CloudResourceOrder, error) {
	var order CloudResourceOrder
	if err := DB.Where("id = ?", id).First(&order).Error; err != nil {
		return nil, err
	}
	return &order, nil
}

func ListCloudOrdersByUser(userId, page, pageSize int) ([]CloudResourceOrder, int64, error) {
	var total int64
	if err := DB.Model(&CloudResourceOrder{}).Where("user_id = ?", userId).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	orders := make([]CloudResourceOrder, 0)
	err := DB.Where("user_id = ?", userId).Order("id DESC").
		Limit(pageSize).Offset((page - 1) * pageSize).Find(&orders).Error
	return orders, total, err
}

func ListCloudOrdersAdmin(status string, page, pageSize int) ([]CloudResourceOrder, int64, error) {
	var total int64
	query := DB.Model(&CloudResourceOrder{})
	if status != "" {
		query = query.Where("status = ?", status)
	}
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	orders := make([]CloudResourceOrder, 0)
	listQuery := DB.Order("id DESC").Limit(pageSize).Offset((page - 1) * pageSize)
	if status != "" {
		listQuery = listQuery.Where("status = ?", status)
	}
	err := listQuery.Find(&orders).Error
	return orders, total, err
}

// --- instance queries ---

func GetCloudResourceInstance(id int) (*CloudResourceInstance, error) {
	var instance CloudResourceInstance
	if err := DB.Where("id = ?", id).First(&instance).Error; err != nil {
		return nil, err
	}
	return &instance, nil
}

func ListCloudInstancesByUser(userId int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where("user_id = ? AND status NOT IN ?", userId,
		[]string{constant.CloudInstanceStatusDeleted, constant.CloudInstanceStatusCanceled}).
		Order("id DESC").Find(&instances).Error
	return instances, err
}

// ListCloudInstancesByNode returns every instance attached to a node,
// including terminal ones, because the reconcile worker must clean up their
// leftover containers.
func ListCloudInstancesByNode(nodeId int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where("node_id = ?", nodeId).Order("id ASC").Find(&instances).Error
	return instances, err
}

// CloudInstanceFilter narrows the operator instance list. Zero values mean
// "no filter".
type CloudInstanceFilter struct {
	Status string
	UserId int
	PlanId int
	NodeId int
}

// ListCloudInstancesAdmin returns a paginated instance list for operators.
func ListCloudInstancesAdmin(filter CloudInstanceFilter, page, pageSize int) ([]CloudResourceInstance, int64, error) {
	apply := func(query *gorm.DB) *gorm.DB {
		if filter.Status != "" {
			query = query.Where("status = ?", filter.Status)
		}
		if filter.UserId > 0 {
			query = query.Where("user_id = ?", filter.UserId)
		}
		if filter.PlanId > 0 {
			query = query.Where("plan_id = ?", filter.PlanId)
		}
		if filter.NodeId > 0 {
			query = query.Where("node_id = ?", filter.NodeId)
		}
		return query
	}
	var total int64
	if err := apply(DB.Model(&CloudResourceInstance{})).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	instances := make([]CloudResourceInstance, 0)
	err := apply(DB.Model(&CloudResourceInstance{})).Order("id DESC").Limit(pageSize).Offset((page - 1) * pageSize).Find(&instances).Error
	return instances, total, err
}

// GetCloudOrdersByIds loads a batch of orders for view building.
func GetCloudOrdersByIds(ids []int) ([]CloudResourceOrder, error) {
	orders := make([]CloudResourceOrder, 0, len(ids))
	if len(ids) == 0 {
		return orders, nil
	}
	err := DB.Where("id IN ?", ids).Find(&orders).Error
	return orders, err
}

// UpdateCloudInstanceName changes only the display name of an instance the
// user owns. It reports whether the row was updated.
func UpdateCloudInstanceName(id, userId int, name string, now int64) (bool, error) {
	result := DB.Model(&CloudResourceInstance{}).
		Where("id = ? AND user_id = ? AND status NOT IN ?", id, userId,
			[]string{constant.CloudInstanceStatusCanceled, constant.CloudInstanceStatusDeleted}).
		Updates(map[string]any{"name": name, "updated_at": now})
	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected > 0, nil
}

// CreateCloudResourcePlan inserts a plan.
func CreateCloudResourcePlan(plan *CloudResourcePlan) error {
	return DB.Create(plan).Error
}

// UpdateCloudResourcePlan applies the given columns to a non-deleted plan and
// reports whether the row was updated.
func UpdateCloudResourcePlan(id int, updates map[string]any) (bool, error) {
	result := DB.Model(&CloudResourcePlan{}).Where("id = ? AND deleted_at = 0", id).Updates(updates)
	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected > 0, nil
}

// SoftDeleteCloudResourcePlan hides a plan from every list while keeping the
// row for order snapshots and history.
func SoftDeleteCloudResourcePlan(id int, now int64) (bool, error) {
	result := DB.Model(&CloudResourcePlan{}).
		Where("id = ? AND deleted_at = 0", id).
		Updates(map[string]any{"deleted_at": now, "updated_at": now})
	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected > 0, nil
}

// CreateCloudNode inserts a node.
func CreateCloudNode(node *CloudNode) error {
	return DB.Create(node).Error
}

// UpdateCloudNode applies the given columns to a node.
func UpdateCloudNode(id int, updates map[string]any) (bool, error) {
	result := DB.Model(&CloudNode{}).Where("id = ?", id).Updates(updates)
	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected > 0, nil
}

// DeleteCloudNode removes a node row. Callers must first make sure the node
// has no unfinished instances.
func DeleteCloudNode(id int) (bool, error) {
	result := DB.Where("id = ?", id).Delete(&CloudNode{})
	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected > 0, nil
}

// CountCloudNodeUsage is the capacity model of the design: every unfinished
// instance counts, including stopped and retention-period ones, because the
// disk and the comeback both stay reserved.
func CountCloudNodeUsage(nodeId int) (int64, error) {
	var count int64
	err := DB.Model(&CloudResourceInstance{}).
		Where("node_id = ? AND status NOT IN ?", nodeId, []string{
			constant.CloudInstanceStatusFailed,
			constant.CloudInstanceStatusCanceled,
			constant.CloudInstanceStatusDeleted,
		}).Count(&count).Error
	return count, err
}

// --- worker queries ---

// ListCloudProvisioningCandidates returns queued instances whose retry time
// has come, plus instances stuck in provisioning longer than the given
// threshold, oldest first.
func ListCloudProvisioningCandidates(now, stuckBefore int64, limit int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where(
		"(status = ? AND next_attempt_at <= ?) OR (status = ? AND updated_at <= ?)",
		constant.CloudInstanceStatusQueued, now,
		constant.CloudInstanceStatusProvisioning, stuckBefore,
	).Order("id ASC").Limit(limit).Find(&instances).Error
	return instances, err
}

func HasCloudProvisioningWork(now, stuckBefore int64) bool {
	var count int64
	DB.Model(&CloudResourceInstance{}).Where(
		"(status = ? AND next_attempt_at <= ?) OR (status = ? AND updated_at <= ?)",
		constant.CloudInstanceStatusQueued, now,
		constant.CloudInstanceStatusProvisioning, stuckBefore,
	).Count(&count)
	return count > 0
}

// cloudPowerTransitionalStatuses are the states the power worker drives.
// A deleting instance waits for its retry window before being picked again.
var cloudPowerTransitionalStatuses = []string{
	constant.CloudInstanceStatusStarting,
	constant.CloudInstanceStatusStopping,
	constant.CloudInstanceStatusRestarting,
	constant.CloudInstanceStatusResetting,
}

// ListCloudPowerCandidates returns instances in a transitional power state, or
// deleting instances whose retry window has come.
func ListCloudPowerCandidates(now int64, limit int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where(
		"status IN ? OR (status = ? AND next_attempt_at <= ?)",
		cloudPowerTransitionalStatuses, constant.CloudInstanceStatusDeleting, now,
	).Order("id ASC").Limit(limit).Find(&instances).Error
	return instances, err
}

func HasCloudPowerWork(now int64) bool {
	var count int64
	DB.Model(&CloudResourceInstance{}).Where(
		"status IN ? OR (status = ? AND next_attempt_at <= ?)",
		cloudPowerTransitionalStatuses, constant.CloudInstanceStatusDeleting, now,
	).Count(&count)
	return count > 0
}

// ListOverdueCloudInstances returns running or stopped instances whose expiry
// time has passed, oldest deadline first.
func ListOverdueCloudInstances(now int64, limit int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where("expires_at > 0 AND expires_at <= ? AND status IN ?",
		now, []string{constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped}).
		Order("expires_at ASC, id ASC").Limit(limit).Find(&instances).Error
	return instances, err
}

// ListCloudReminderCandidates returns running or stopped instances inside the
// 3-day reminder window that still owe either reminder. A renewal resets the
// reminded markers, which makes the instance eligible again for its new window.
func ListCloudReminderCandidates(now int64, limit int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	window3d := now + int64(3*24*3600)
	window1d := now + int64(24*3600)
	err := DB.Where(
		"expires_at > ? AND expires_at <= ? AND status IN ? AND (reminded_3d_at = 0 OR (expires_at <= ? AND reminded_1d_at = 0))",
		now, window3d, []string{constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped}, window1d,
	).Order("expires_at ASC, id ASC").Limit(limit).Find(&instances).Error
	return instances, err
}

// ListQueuedCloudTimeoutCandidates returns queued instances that have waited
// in the queue past the timeout and must be canceled and refunded.
func ListQueuedCloudTimeoutCandidates(now int64, limit int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where("status = ? AND created_at <= ?", constant.CloudInstanceStatusQueued, now-int64(24*3600)).
		Order("id ASC").Limit(limit).Find(&instances).Error
	return instances, err
}

// ListExpiredCloudInstances returns expired instances whose container may be
// past its retention window. Retention comes from the frozen plan snapshot, so
// the exact deadline is evaluated per instance by the expiry worker.
func ListExpiredCloudInstances(now int64, limit int) ([]CloudResourceInstance, error) {
	instances := make([]CloudResourceInstance, 0)
	err := DB.Where("status = ? AND expires_at > 0 AND expires_at <= ?", constant.CloudInstanceStatusExpired, now).
		Order("expires_at ASC, id ASC").Limit(limit).Find(&instances).Error
	return instances, err
}

// --- conditional transitions used by the workers ---

// TransitionCloudInstance moves one instance between statuses with a
// conditional update and reports whether the transition was actually applied.
func TransitionCloudInstance(id int, from, to string, extraUpdates map[string]any) (bool, error) {
	return TransitionCloudInstanceIn(id, []string{from}, to, extraUpdates)
}

// TransitionCloudInstanceIn is the multi-source form used where a worker may
// legitimately pick up more than one status (for example provisioning retries
// from queued or from a stuck provisioning state).
func TransitionCloudInstanceIn(id int, fromStatuses []string, to string, extraUpdates map[string]any) (bool, error) {
	updates := map[string]any{
		"status":     to,
		"updated_at": common.GetTimestamp(),
	}
	for key, value := range extraUpdates {
		updates[key] = value
	}
	result := DB.Model(&CloudResourceInstance{}).Where("id = ? AND status IN ?", id, fromStatuses).Updates(updates)
	if result.Error != nil {
		return false, result.Error
	}
	return result.RowsAffected > 0, nil
}

// --- node queries ---

func ListCloudNodes() ([]CloudNode, error) {
	nodes := make([]CloudNode, 0)
	err := DB.Order("id ASC").Find(&nodes).Error
	return nodes, err
}

func ListEnabledCloudNodes() ([]CloudNode, error) {
	nodes := make([]CloudNode, 0)
	err := DB.Where("status = ?", constant.CloudNodeStatusEnabled).Order("id ASC").Find(&nodes).Error
	return nodes, err
}

func GetCloudNode(id int) (*CloudNode, error) {
	var node CloudNode
	if err := DB.Where("id = ?", id).First(&node).Error; err != nil {
		return nil, err
	}
	return &node, nil
}

func TouchCloudNodeHeartbeat(id int, now int64) {
	if err := DB.Model(&CloudNode{}).Where("id = ?", id).Update("heartbeat_at", now).Error; err != nil {
		common.SysLog(common.LogText("failed to update cloud node %d heartbeat: %s", id, err.Error()))
	}
}

// --- event queries ---

func ListCloudEvents(instanceId, orderId int, eventType string, page, pageSize int) ([]CloudResourceEvent, int64, error) {
	var total int64
	query := DB.Model(&CloudResourceEvent{})
	if instanceId > 0 {
		query = query.Where("instance_id = ?", instanceId)
	}
	if orderId > 0 {
		query = query.Where("order_id = ?", orderId)
	}
	if eventType != "" {
		query = query.Where("type = ?", eventType)
	}
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	events := make([]CloudResourceEvent, 0)
	listQuery := DB.Order("id DESC").Limit(pageSize).Offset((page - 1) * pageSize)
	if instanceId > 0 {
		listQuery = listQuery.Where("instance_id = ?", instanceId)
	}
	if orderId > 0 {
		listQuery = listQuery.Where("order_id = ?", orderId)
	}
	if eventType != "" {
		listQuery = listQuery.Where("type = ?", eventType)
	}
	err := listQuery.Find(&events).Error
	return events, total, err
}
