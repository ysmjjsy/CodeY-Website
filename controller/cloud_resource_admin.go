package controller

import (
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service/cloudresource"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const (
	cloudNodeOnlineWindowSeconds = 90
	cloudPlanMaxRetentionDays    = 3650
	cloudPlanMaxImageLength      = 256
	cloudPlanMaxDurationSeconds  = int64(100 * 365 * 24 * 3600)
	cloudNodeMaxCapacity         = 10000
)

// --- plans ---

func cloudImageChoices(c *gin.Context) ([]string, bool) {
	images, err := cloudresource.AvailableComputerImages(c.Request.Context())
	if err != nil {
		writeCloudBusinessError(c, http.StatusServiceUnavailable, constant.CloudErrCodeNodeOffline, "Could not load image versions from cloud nodes.")
		return nil, false
	}
	images = slices.DeleteFunc(images, func(image string) bool {
		return image == "" || utf8.RuneCountInString(image) > cloudPlanMaxImageLength
	})
	return images, true
}

func AdminListCloudImages(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	if images, ok := cloudImageChoices(c); ok {
		common.ApiSuccess(c, images)
	}
}

// Recheck on save and publication: the node inventory may have changed while
// the editor was open. Delisting must still be possible during an outage.
func checkCloudPlanImage(c *gin.Context, plan *model.CloudResourcePlan) bool {
	spec, err := plan.GetSpec()
	if err != nil || spec.Image == "" {
		common.ApiErrorStatus(c, http.StatusBadRequest, cloudPlanInputMessage("Select an available image version."))
		return false
	}
	images, ok := cloudImageChoices(c)
	if !ok {
		return false
	}
	if !slices.Contains(images, spec.Image) {
		common.ApiErrorStatus(c, http.StatusBadRequest, cloudPlanInputMessage("Select an available image version."))
		return false
	}
	return true
}

// AdminListCloudPlans lists every non-deleted plan, drafts and delisted included.
func AdminListCloudPlans(c *gin.Context) {
	plans, err := model.ListCloudPlans(true)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	views := make([]dto.CloudPlanView, 0, len(plans))
	for i := range plans {
		views = append(views, buildCloudPlanView(&plans[i]))
	}
	common.ApiSuccess(c, views)
}

// AdminGetCloudPlan returns one non-deleted plan.
func AdminGetCloudPlan(c *gin.Context) {
	planId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
		return
	}
	plan, err := model.GetCloudResourcePlan(planId)
	if err != nil || plan.DeletedAt != 0 {
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudModelError(c, err)
			return
		}
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
		return
	}
	common.ApiSuccess(c, buildCloudPlanView(plan))
}

func decodeCloudPlanRequest(c *gin.Context) (*dto.CloudPlanRequest, bool) {
	var req dto.CloudPlanRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return nil, false
	}
	return &req, true
}

func cloudPlanInputMessage(message string) *common.Message {
	return common.NewMessage(message)
}

// applyCloudPlanRequest merges the provided fields into plan and returns a
// validation message when the merged plan is not valid.
func applyCloudPlanRequest(plan *model.CloudResourcePlan, req *dto.CloudPlanRequest) *common.Message {
	if req.Name != nil {
		plan.Name = strings.TrimSpace(*req.Name)
	}
	if req.Description != nil {
		plan.Description = strings.TrimSpace(*req.Description)
	}
	if req.Cover != nil {
		plan.Cover = strings.TrimSpace(*req.Cover)
	}
	if req.ResourceType != nil {
		plan.ResourceType = strings.TrimSpace(*req.ResourceType)
	}
	if req.Spec != nil {
		encoded, err := common.Marshal(req.Spec)
		if err != nil {
			return cloudPlanInputMessage("Invalid spec")
		}
		plan.SpecJson = string(encoded)
	}
	if req.BillingType != nil {
		plan.BillingType = strings.TrimSpace(*req.BillingType)
	}
	if req.PriceQuota != nil {
		plan.PriceQuota = *req.PriceQuota
	}
	if req.DurationSeconds != nil {
		plan.DurationSeconds = *req.DurationSeconds
	}
	if req.ReviewRequired != nil {
		plan.ReviewRequired = *req.ReviewRequired
	}
	if req.RetentionDays != nil {
		plan.RetentionDays = *req.RetentionDays
	}
	if req.Status != nil {
		plan.Status = strings.TrimSpace(*req.Status)
	}
	if req.SortOrder != nil {
		plan.SortOrder = *req.SortOrder
	}
	return validateCloudPlan(plan)
}

func validateCloudPlan(plan *model.CloudResourcePlan) *common.Message {
	if plan.Name == "" || utf8.RuneCountInString(plan.Name) > 128 {
		return cloudPlanInputMessage("Plan name is required and must be at most 128 characters")
	}
	if utf8.RuneCountInString(plan.Cover) > 512 {
		return cloudPlanInputMessage("Cover must be at most 512 characters")
	}
	if utf8.RuneCountInString(plan.Description) > 5000 {
		return cloudPlanInputMessage("Description must be at most 5000 characters")
	}
	if plan.ResourceType != constant.CloudResourceTypeCloudComputer {
		return cloudPlanInputMessage("Unsupported resource type")
	}
	switch plan.BillingType {
	case constant.CloudPlanBillingFree:
		if plan.PriceQuota != 0 {
			return cloudPlanInputMessage("A free plan must have a price of 0")
		}
	case constant.CloudPlanBillingPaid:
		if plan.PriceQuota <= 0 || plan.PriceQuota > common.MaxWalletQuota {
			return cloudPlanInputMessage("Price must be greater than 0 and within the wallet limit")
		}
	default:
		return cloudPlanInputMessage("Billing type must be free or paid")
	}
	if plan.DurationSeconds < 0 || plan.DurationSeconds > cloudPlanMaxDurationSeconds {
		return cloudPlanInputMessage("Duration is out of range")
	}
	if plan.RetentionDays < 0 || plan.RetentionDays > cloudPlanMaxRetentionDays {
		return cloudPlanInputMessage("Retention days are out of range")
	}
	switch plan.Status {
	case constant.CloudPlanStatusDraft, constant.CloudPlanStatusListed, constant.CloudPlanStatusDelisted:
	default:
		return cloudPlanInputMessage("Plan status must be draft, listed or delisted")
	}
	spec, err := plan.GetSpec()
	if err != nil || spec == nil {
		return cloudPlanInputMessage("Invalid spec")
	}
	if spec.CPUCores < 0 || spec.CPUCores > 64 || spec.MemoryGB < 0 || spec.MemoryGB > 1024 {
		return cloudPlanInputMessage("CPU cores or memory are out of range")
	}
	if utf8.RuneCountInString(spec.Disk) > 256 || utf8.RuneCountInString(spec.Image) > cloudPlanMaxImageLength {
		return cloudPlanInputMessage("Disk or image description is too long")
	}
	return nil
}

// AdminCreateCloudPlan creates a plan. Omitted fields take their defaults:
// draft status, 7 retention days, the cloud_computer resource type.
func AdminCreateCloudPlan(c *gin.Context) {
	req, ok := decodeCloudPlanRequest(c)
	if !ok {
		return
	}
	now := common.GetTimestamp()
	plan := &model.CloudResourcePlan{
		ResourceType:  constant.CloudResourceTypeCloudComputer,
		BillingType:   constant.CloudPlanBillingFree,
		RetentionDays: 7,
		Status:        constant.CloudPlanStatusDraft,
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	if message := applyCloudPlanRequest(plan, req); message != nil {
		common.ApiErrorStatus(c, http.StatusBadRequest, message)
		return
	}
	if !checkCloudPlanImage(c, plan) {
		return
	}
	if err := model.CreateCloudResourcePlan(plan); err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudPlanView(plan))
}

// AdminUpdateCloudPlan applies a full (PUT) or partial (PATCH) plan update.
// Sold instances keep their frozen snapshot, so editing never rewrites them.
func AdminUpdateCloudPlan(c *gin.Context) {
	planId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
		return
	}
	req, ok := decodeCloudPlanRequest(c)
	if !ok {
		return
	}
	plan, err := model.GetCloudResourcePlan(planId)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
			return
		}
		writeCloudModelError(c, err)
		return
	}
	if plan.DeletedAt != 0 {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The cloud resource plan has been deleted")
		return
	}
	if message := applyCloudPlanRequest(plan, req); message != nil {
		common.ApiErrorStatus(c, http.StatusBadRequest, message)
		return
	}
	if (req.Spec != nil || plan.Status == constant.CloudPlanStatusListed) && !checkCloudPlanImage(c, plan) {
		return
	}
	updated, err := model.UpdateCloudResourcePlan(planId, map[string]any{
		"name":             plan.Name,
		"description":      plan.Description,
		"cover":            plan.Cover,
		"resource_type":    plan.ResourceType,
		"spec_json":        plan.SpecJson,
		"billing_type":     plan.BillingType,
		"price_quota":      plan.PriceQuota,
		"duration_seconds": plan.DurationSeconds,
		"review_required":  plan.ReviewRequired,
		"retention_days":   plan.RetentionDays,
		"status":           plan.Status,
		"sort_order":       plan.SortOrder,
		"updated_at":       common.GetTimestamp(),
	})
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !updated {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
		return
	}
	reloaded, err := model.GetCloudResourcePlan(planId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudPlanView(reloaded))
}

// AdminDeleteCloudPlan soft-deletes a plan. Sold instances keep working from
// their order snapshots.
func AdminDeleteCloudPlan(c *gin.Context) {
	planId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
		return
	}
	deleted, err := model.SoftDeleteCloudResourcePlan(planId, common.GetTimestamp())
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !deleted {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource plan does not exist")
		return
	}
	common.ApiSuccess(c, gin.H{"id": planId})
}

// --- orders ---

// AdminListCloudOrders lists orders of every user, optionally by status.
func AdminListCloudOrders(c *gin.Context) {
	page, pageSize := cloudPageQuery(c)
	status := strings.TrimSpace(c.Query("status"))
	orders, total, err := model.ListCloudOrdersAdmin(status, page, pageSize)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{
		"items":     buildCloudOrderViews(orders, true),
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// AdminApproveCloudOrder approves a pending order and queues its instance.
func AdminApproveCloudOrder(c *gin.Context) {
	adminId := c.GetInt("id")
	orderId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource order does not exist")
		return
	}
	var req dto.CloudReviewRequest
	if c.Request.ContentLength > 0 {
		if err := common.DecodeJson(c.Request.Body, &req); err != nil {
			writeCloudInvalidParams(c)
			return
		}
	}
	note := strings.TrimSpace(req.Note)
	if utf8.RuneCountInString(note) > 500 {
		writeCloudInvalidParams(c)
		return
	}
	order, instance, _, err := model.ReviewCloudOrder(orderId, adminId, true, note)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	instanceId := 0
	if instance != nil {
		instanceId = instance.Id
	}
	model.RecordCloudEvent(instanceId, order.Id, constant.CloudEventOrderApproved, constant.CloudEventActorAdmin, adminId, map[string]any{"note": note})
	if instance != nil {
		model.RecordCloudEvent(instance.Id, order.Id, constant.CloudEventInstanceCreated, constant.CloudEventActorSystem, 0, map[string]any{"plan_id": order.PlanId})
		wakeCloudProvisioning()
	}
	common.ApiSuccess(c, buildCloudOrderView(order, ""))
}

// AdminRejectCloudOrder rejects a pending order; a paid order is refunded.
func AdminRejectCloudOrder(c *gin.Context) {
	adminId := c.GetInt("id")
	orderId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource order does not exist")
		return
	}
	var req dto.CloudReviewRequest
	if c.Request.ContentLength > 0 {
		if err := common.DecodeJson(c.Request.Body, &req); err != nil {
			writeCloudInvalidParams(c)
			return
		}
	}
	note := strings.TrimSpace(req.Note)
	if utf8.RuneCountInString(note) > 500 {
		writeCloudInvalidParams(c)
		return
	}
	order, _, refunded, err := model.ReviewCloudOrder(orderId, adminId, false, note)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	model.RecordCloudEvent(0, order.Id, constant.CloudEventOrderRejected, constant.CloudEventActorAdmin, adminId,
		map[string]any{"note": note, "refunded": refunded})
	common.ApiSuccess(c, gin.H{"order": buildCloudOrderView(order, ""), "refunded": refunded})
}

// AdminRefundCloudOrder refunds a purchase order by hand and, when the
// instance is still alive, moves it to deleting so the container is torn down.
func AdminRefundCloudOrder(c *gin.Context) {
	adminId := c.GetInt("id")
	orderId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource order does not exist")
		return
	}
	var req dto.CloudRefundRequest
	if c.Request.ContentLength > 0 {
		if err := common.DecodeJson(c.Request.Body, &req); err != nil {
			writeCloudInvalidParams(c)
			return
		}
	}
	reason := strings.TrimSpace(req.Reason)
	if utf8.RuneCountInString(reason) > 500 {
		writeCloudInvalidParams(c)
		return
	}
	order, err := model.GetCloudResourceOrder(orderId)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource order does not exist")
			return
		}
		writeCloudModelError(c, err)
		return
	}
	if order.Kind != constant.CloudOrderKindPurchase {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "Only purchase orders can be refunded")
		return
	}
	result, refunded, err := model.RefundCloudOrder(orderId, reason)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !refunded || result == nil {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The order cannot be refunded in its current state")
		return
	}
	instanceId := order.InstanceId
	if instanceId > 0 {
		instance, instanceErr := model.GetCloudResourceInstance(instanceId)
		if instanceErr == nil {
			transitioned, transErr := model.TransitionCloudInstanceIn(instance.Id,
				[]string{
					constant.CloudInstanceStatusQueued,
					constant.CloudInstanceStatusProvisioning,
					constant.CloudInstanceStatusRunning,
					constant.CloudInstanceStatusStopped,
					constant.CloudInstanceStatusStarting,
					constant.CloudInstanceStatusStopping,
					constant.CloudInstanceStatusRestarting,
					constant.CloudInstanceStatusResetting,
					constant.CloudInstanceStatusExpired,
				},
				constant.CloudInstanceStatusDeleting,
				map[string]any{"attempts": 0, "next_attempt_at": common.GetTimestamp(), "last_error": "refunded"})
			if transErr != nil {
				common.SysError(common.LogText("failed to mark refunded cloud instance %d for deletion: %s", instance.Id, transErr.Error()))
			} else if transitioned {
				wakeCloudPower()
			}
		} else if !errors.Is(instanceErr, gorm.ErrRecordNotFound) {
			common.SysError(common.LogText("failed to load refunded cloud instance %d: %s", instanceId, instanceErr.Error()))
		}
	}
	model.RecordCloudEvent(instanceId, order.Id, constant.CloudEventOrderRefunded, constant.CloudEventActorAdmin, adminId,
		map[string]any{"reason": reason, "price_quota": order.PriceQuota})
	reloaded, err := model.GetCloudResourceOrder(orderId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"order": buildCloudOrderView(reloaded, ""), "refunded": true})
}

// --- instances ---

// AdminListCloudInstances lists instances of every user with filters.
func AdminListCloudInstances(c *gin.Context) {
	page, pageSize := cloudPageQuery(c)
	filter := model.CloudInstanceFilter{Status: strings.TrimSpace(c.Query("status"))}
	if raw := strings.TrimSpace(c.Query("user_id")); raw != "" {
		if value, err := strconv.Atoi(raw); err == nil && value > 0 {
			filter.UserId = value
		}
	}
	if raw := strings.TrimSpace(c.Query("plan_id")); raw != "" {
		if value, err := strconv.Atoi(raw); err == nil && value > 0 {
			filter.PlanId = value
		}
	}
	if raw := strings.TrimSpace(c.Query("node_id")); raw != "" {
		if value, err := strconv.Atoi(raw); err == nil && value > 0 {
			filter.NodeId = value
		}
	}
	instances, total, err := model.ListCloudInstancesAdmin(filter, page, pageSize)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	userIds := make([]int, 0, len(instances))
	for i := range instances {
		userIds = append(userIds, instances[i].UserId)
	}
	common.ApiSuccess(c, gin.H{
		"items":     buildCloudInstanceViews(instances, loadCloudUsernames(userIds)),
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

func loadCloudInstanceForAdmin(c *gin.Context) (*model.CloudResourceInstance, bool) {
	instanceId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud computer does not exist")
		return nil, false
	}
	instance, err := model.GetCloudResourceInstance(instanceId)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud computer does not exist")
			return nil, false
		}
		writeCloudModelError(c, err)
		return nil, false
	}
	return instance, true
}

func answerAdminCloudInstance(c *gin.Context, instanceId int) {
	reloaded, err := model.GetCloudResourceInstance(instanceId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudInstanceViewFor(reloaded, ""))
}

// AdminRetryCloudInstance resets a stuck queued or provisioning instance so the
// provisioning worker drives it again immediately.
func AdminRetryCloudInstance(c *gin.Context) {
	instance, ok := loadCloudInstanceForAdmin(c)
	if !ok {
		return
	}
	result := model.DB.Model(&model.CloudResourceInstance{}).
		Where("id = ? AND status IN ?", instance.Id, []string{constant.CloudInstanceStatusQueued, constant.CloudInstanceStatusProvisioning}).
		Updates(map[string]any{
			"status":          constant.CloudInstanceStatusQueued,
			"attempts":        0,
			"next_attempt_at": int64(0),
			"last_error":      "",
			"updated_at":      common.GetTimestamp(),
		})
	if result.Error != nil {
		writeCloudModelError(c, result.Error)
		return
	}
	if result.RowsAffected == 0 {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "Only queued or provisioning instances can be retried")
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventProvisionStarted, constant.CloudEventActorAdmin, c.GetInt("id"),
		map[string]any{"action": "retry"})
	wakeCloudProvisioning()
	answerAdminCloudInstance(c, instance.Id)
}

// AdminStartCloudInstance moves a stopped instance to starting.
func AdminStartCloudInstance(c *gin.Context) {
	instance, ok := loadCloudInstanceForAdmin(c)
	if !ok {
		return
	}
	transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusStopped, constant.CloudInstanceStatusStarting,
		map[string]any{"last_error": "", "next_attempt_at": int64(0)})
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !transitioned {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The instance is not in a state that allows this action")
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventRunning, constant.CloudEventActorAdmin, c.GetInt("id"), map[string]any{"action": "start"})
	wakeCloudPower()
	answerAdminCloudInstance(c, instance.Id)
}

// AdminStopCloudInstance moves an active instance to stopping.
func AdminStopCloudInstance(c *gin.Context) {
	instance, ok := loadCloudInstanceForAdmin(c)
	if !ok {
		return
	}
	transitioned, err := model.TransitionCloudInstanceIn(instance.Id,
		[]string{
			constant.CloudInstanceStatusRunning,
			constant.CloudInstanceStatusStarting,
			constant.CloudInstanceStatusRestarting,
			constant.CloudInstanceStatusResetting,
		},
		constant.CloudInstanceStatusStopping,
		map[string]any{"last_error": "", "next_attempt_at": int64(0)})
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !transitioned {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The instance is not in a state that allows this action")
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventStopped, constant.CloudEventActorAdmin, c.GetInt("id"), map[string]any{"action": "stop"})
	wakeCloudPower()
	answerAdminCloudInstance(c, instance.Id)
}

// AdminDeleteCloudInstance force-deletes an instance from any non-terminal
// state by moving it to deleting; the power worker removes container and volume.
func AdminDeleteCloudInstance(c *gin.Context) {
	instance, ok := loadCloudInstanceForAdmin(c)
	if !ok {
		return
	}
	transitioned, err := model.TransitionCloudInstanceIn(instance.Id,
		[]string{
			constant.CloudInstanceStatusQueued,
			constant.CloudInstanceStatusProvisioning,
			constant.CloudInstanceStatusRunning,
			constant.CloudInstanceStatusStopped,
			constant.CloudInstanceStatusStarting,
			constant.CloudInstanceStatusStopping,
			constant.CloudInstanceStatusRestarting,
			constant.CloudInstanceStatusResetting,
			constant.CloudInstanceStatusExpired,
			constant.CloudInstanceStatusFailed,
			constant.CloudInstanceStatusCanceled,
		},
		constant.CloudInstanceStatusDeleting,
		map[string]any{"attempts": 0, "next_attempt_at": common.GetTimestamp(), "last_error": ""})
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !transitioned {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The instance cannot be deleted in its current state")
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventDeleted, constant.CloudEventActorAdmin, c.GetInt("id"), map[string]any{"action": "delete"})
	wakeCloudPower()
	answerAdminCloudInstance(c, instance.Id)
}

// --- nodes ---

func buildCloudNodeView(node *model.CloudNode, usage int64, now int64) dto.CloudNodeView {
	return dto.CloudNodeView{
		Id:          node.Id,
		Name:        node.Name,
		ApiUrl:      node.ApiUrl,
		Capacity:    node.Capacity,
		Usage:       usage,
		Status:      node.Status,
		HeartbeatAt: node.HeartbeatAt,
		Online:      node.HeartbeatAt > 0 && now-node.HeartbeatAt <= cloudNodeOnlineWindowSeconds,
		CreatedAt:   node.CreatedAt,
		UpdatedAt:   node.UpdatedAt,
	}
}

// AdminListCloudNodes lists every node with its database-counted usage.
func AdminListCloudNodes(c *gin.Context) {
	nodes, err := model.ListCloudNodes()
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	now := common.GetTimestamp()
	views := make([]dto.CloudNodeView, 0, len(nodes))
	for i := range nodes {
		usage, usageErr := model.CountCloudNodeUsage(nodes[i].Id)
		if usageErr != nil {
			writeCloudModelError(c, usageErr)
			return
		}
		views = append(views, buildCloudNodeView(&nodes[i], usage, now))
	}
	common.ApiSuccess(c, views)
}

func validateCloudNode(node *model.CloudNode) *common.Message {
	node.Name = strings.TrimSpace(node.Name)
	node.ApiUrl = strings.TrimRight(strings.TrimSpace(node.ApiUrl), "/")
	if node.Name == "" || utf8.RuneCountInString(node.Name) > 128 {
		return common.NewMessage("Node name is required and must be at most 128 characters")
	}
	parsed, err := url.Parse(node.ApiUrl)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" || len(node.ApiUrl) > 512 {
		return common.NewMessage("Node URL must be a valid http or https address")
	}
	if node.Capacity < 0 || node.Capacity > cloudNodeMaxCapacity {
		return common.NewMessage("Node capacity is out of range")
	}
	switch node.Status {
	case constant.CloudNodeStatusEnabled, constant.CloudNodeStatusDisabled:
	default:
		return common.NewMessage("Node status must be enabled or disabled")
	}
	return nil
}

// AdminCreateCloudNode registers a node agent.
func AdminCreateCloudNode(c *gin.Context) {
	var req dto.CloudNodeRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	now := common.GetTimestamp()
	node := &model.CloudNode{Status: constant.CloudNodeStatusEnabled, CreatedAt: now, UpdatedAt: now}
	if req.Name != nil {
		node.Name = *req.Name
	}
	if req.ApiUrl != nil {
		node.ApiUrl = *req.ApiUrl
	}
	if req.Capacity != nil {
		node.Capacity = *req.Capacity
	}
	if req.Status != nil {
		node.Status = strings.TrimSpace(*req.Status)
	}
	if message := validateCloudNode(node); message != nil {
		common.ApiErrorStatus(c, http.StatusBadRequest, message)
		return
	}
	if err := model.CreateCloudNode(node); err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudNodeView(node, 0, now))
}

// AdminUpdateCloudNode applies a partial node update.
func AdminUpdateCloudNode(c *gin.Context) {
	nodeId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The node does not exist")
		return
	}
	var req dto.CloudNodeRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	node, err := model.GetCloudNode(nodeId)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The node does not exist")
			return
		}
		writeCloudModelError(c, err)
		return
	}
	if req.Name != nil {
		node.Name = *req.Name
	}
	if req.ApiUrl != nil {
		node.ApiUrl = *req.ApiUrl
	}
	if req.Capacity != nil {
		node.Capacity = *req.Capacity
	}
	if req.Status != nil {
		node.Status = strings.TrimSpace(*req.Status)
	}
	if message := validateCloudNode(node); message != nil {
		common.ApiErrorStatus(c, http.StatusBadRequest, message)
		return
	}
	if _, err := model.UpdateCloudNode(nodeId, map[string]any{
		"name":       node.Name,
		"api_url":    node.ApiUrl,
		"capacity":   node.Capacity,
		"status":     node.Status,
		"updated_at": common.GetTimestamp(),
	}); err != nil {
		writeCloudModelError(c, err)
		return
	}
	reloaded, err := model.GetCloudNode(nodeId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	usage, err := model.CountCloudNodeUsage(nodeId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudNodeView(reloaded, usage, common.GetTimestamp()))
}

// AdminDeleteCloudNode removes a node that has no unfinished instances.
func AdminDeleteCloudNode(c *gin.Context) {
	nodeId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The node does not exist")
		return
	}
	if _, err := model.GetCloudNode(nodeId); err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The node does not exist")
			return
		}
		writeCloudModelError(c, err)
		return
	}
	usage, err := model.CountCloudNodeUsage(nodeId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if usage > 0 {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The node still has unfinished instances")
		return
	}
	deleted, err := model.DeleteCloudNode(nodeId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !deleted {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The node does not exist")
		return
	}
	common.ApiSuccess(c, gin.H{"id": nodeId})
}

// --- events ---

// AdminListCloudEvents lists the cloud audit trail with optional filters.
func AdminListCloudEvents(c *gin.Context) {
	page, pageSize := cloudPageQuery(c)
	instanceId, _ := strconv.Atoi(strings.TrimSpace(c.Query("instance_id")))
	orderId, _ := strconv.Atoi(strings.TrimSpace(c.Query("order_id")))
	eventType := strings.TrimSpace(c.Query("type"))
	events, total, err := model.ListCloudEvents(instanceId, orderId, eventType, page, pageSize)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	views := make([]dto.CloudEventView, 0, len(events))
	for i := range events {
		view := dto.CloudEventView{
			Id:         events[i].Id,
			InstanceId: events[i].InstanceId,
			OrderId:    events[i].OrderId,
			Type:       events[i].Type,
			ActorType:  events[i].ActorType,
			ActorId:    events[i].ActorId,
			CreatedAt:  events[i].CreatedAt,
		}
		if events[i].Payload != "" {
			payload := map[string]any{}
			if err := common.UnmarshalJsonStr(events[i].Payload, &payload); err == nil {
				view.Payload = payload
			}
		}
		views = append(views, view)
	}
	common.ApiSuccess(c, gin.H{
		"items":     views,
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}
