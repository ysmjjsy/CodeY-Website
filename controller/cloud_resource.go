package controller

import (
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/service/cloudresource"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const cloudClientRequestIdMaxLen = 64

// writeCloudInvalidParams answers a request whose parameters failed validation.
func writeCloudInvalidParams(c *gin.Context) {
	common.ApiErrorStatus(c, http.StatusBadRequest, common.NewMessage("Invalid parameters"))
}

// writeCloudBusinessError answers a business rejection with a stable CLOUD_*
// code. Cloud codes never start with AUTH_: the desktop client treats every
// AUTH_* error as a dead session and would sign the user out.
func writeCloudBusinessError(c *gin.Context, status int, code, message string, params ...map[string]any) {
	common.ApiErrorStatus(c, status, common.NewMessage(message, params...), gin.H{"code": code})
}

// writeCloudModelError maps the model-layer cloud errors to HTTP answers.
func writeCloudModelError(c *gin.Context, err error) bool {
	switch {
	case errors.Is(err, model.ErrCloudPlanNotFound), errors.Is(err, model.ErrCloudOrderNotFound), errors.Is(err, model.ErrCloudInstanceNotFound):
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource was not found")
	case errors.Is(err, model.ErrCloudPlanUnavailable):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodePlanUnavailable, "This cloud resource plan is not available")
	case errors.Is(err, model.ErrCloudInsufficientBalance):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInsufficientBalance, "Insufficient balance for this cloud resource")
	case errors.Is(err, model.ErrCloudFreeLimitReached):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeFreeLimitReached, "You already have an active free cloud computer")
	case errors.Is(err, model.ErrCloudOrderNotCancelable):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeOrderNotCancelable, "The order cannot be cancelled in its current state")
	case errors.Is(err, model.ErrCloudOrderNotPending):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The order is not waiting for review")
	case errors.Is(err, model.ErrCloudInstanceInvalidState):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The instance is not in a state that allows this action")
	case errors.Is(err, model.ErrCloudPlanNotRenewable):
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "This cloud computer cannot be renewed")
	case errors.Is(err, model.ErrCloudPriceOutOfRange):
		writeCloudBusinessError(c, http.StatusBadRequest, constant.CloudErrCodeInvalidState, "The price is out of range")
	case errors.Is(err, gorm.ErrRecordNotFound):
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource was not found")
	default:
		common.SysError(common.LogText("cloud resource request failed: %s", err.Error()))
		common.ApiErrorStatus(c, http.StatusInternalServerError, common.NewMessage("Internal server error"))
	}
	return true
}

func validCloudClientRequestId(id string) bool {
	return id != "" && len(id) <= cloudClientRequestIdMaxLen
}

func cloudPageQuery(c *gin.Context) (int, int) {
	pageInfo := common.GetPageQuery(c)
	return pageInfo.Page, pageInfo.PageSize
}

// loadOwnedCloudInstance loads an instance the caller owns. Instances of
// other users answer exactly like missing ones (404), so IDs cannot be probed.
func loadOwnedCloudInstance(c *gin.Context, userId int) (*model.CloudResourceInstance, bool) {
	id, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource was not found")
		return nil, false
	}
	instance, err := model.GetCloudResourceInstance(id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource was not found")
			return nil, false
		}
		writeCloudModelError(c, err)
		return nil, false
	}
	if instance.UserId != userId {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource was not found")
		return nil, false
	}
	return instance, true
}

// wakeCloudProvisioning asks the system task runner to run the provisioning
// sweep right away instead of waiting for the next scheduler interval.
func wakeCloudProvisioning() {
	if _, _, err := service.EnqueueSystemTask(model.SystemTaskTypeCloudProvision, nil); err != nil {
		common.SysLog(common.LogText("failed to wake cloud provisioning task: %s", err.Error()))
	}
}

// wakeCloudPower asks the system task runner to run the power sweep right away.
func wakeCloudPower() {
	if _, _, err := service.EnqueueSystemTask(model.SystemTaskTypeCloudPower, nil); err != nil {
		common.SysLog(common.LogText("failed to wake cloud power task: %s", err.Error()))
	}
}

// --- plans ---

func listCloudPlansForUser(c *gin.Context) {
	plans, err := model.ListCloudPlans(false)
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

// GetCloudPublicPlans lists listed plans without requiring a login.
func GetCloudPublicPlans(c *gin.Context) {
	listCloudPlansForUser(c)
}

// GetCloudPlans lists listed plans for a signed-in user.
func GetCloudPlans(c *gin.Context) {
	listCloudPlansForUser(c)
}

// --- orders ---

// PurchaseCloudResource places a purchase order. client_request_id makes the
// call idempotent: a repeated request returns the original order instead of
// charging again.
func PurchaseCloudResource(c *gin.Context) {
	userId := c.GetInt("id")
	var req dto.CloudPurchaseRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	req.ClientRequestId = strings.TrimSpace(req.ClientRequestId)
	req.Name = strings.TrimSpace(req.Name)
	if req.PlanId <= 0 || !validCloudClientRequestId(req.ClientRequestId) || utf8.RuneCountInString(req.Name) > model.CloudMaxInstanceNameLen {
		writeCloudInvalidParams(c)
		return
	}
	order, instance, err := model.PurchaseCloudResource(userId, req.PlanId, req.Name, req.ClientRequestId)
	if err != nil {
		var duplicate *model.CloudDuplicateRequestError
		if errors.As(err, &duplicate) {
			answerCloudDuplicateOrder(c, userId, duplicate.Order)
			return
		}
		writeCloudModelError(c, err)
		return
	}
	payload := map[string]any{"plan_id": order.PlanId, "kind": order.Kind, "price_quota": order.PriceQuota}
	if instance != nil {
		model.RecordCloudEvent(instance.Id, order.Id, constant.CloudEventOrderCreated, constant.CloudEventActorUser, userId, payload)
		model.RecordCloudEvent(instance.Id, order.Id, constant.CloudEventInstanceCreated, constant.CloudEventActorSystem, 0, map[string]any{"plan_id": order.PlanId})
		wakeCloudProvisioning()
	} else {
		model.RecordCloudEvent(0, order.Id, constant.CloudEventOrderCreated, constant.CloudEventActorUser, userId, payload)
	}
	result := dto.CloudPurchaseResult{Order: buildCloudOrderView(order, "")}
	if instance != nil {
		view := buildCloudInstanceViewFor(instance, "")
		result.Instance = &view
	}
	common.ApiSuccess(c, result)
}

func answerCloudDuplicateOrder(c *gin.Context, userId int, order *model.CloudResourceOrder) {
	result := dto.CloudPurchaseResult{Order: buildCloudOrderView(order, "")}
	if order.InstanceId > 0 {
		instance, err := model.GetCloudResourceInstance(order.InstanceId)
		if err == nil && instance.UserId == userId {
			view := buildCloudInstanceViewFor(instance, "")
			result.Instance = &view
		}
	}
	common.ApiSuccess(c, result)
}

// GetCloudOrders lists the caller's cloud orders, newest first.
func GetCloudOrders(c *gin.Context) {
	userId := c.GetInt("id")
	page, pageSize := cloudPageQuery(c)
	orders, total, err := model.ListCloudOrdersByUser(userId, page, pageSize)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{
		"items":     buildCloudOrderViews(orders, false),
		"total":     total,
		"page":      page,
		"page_size": pageSize,
	})
}

// CancelCloudOrder cancels a queued order and refunds it in full.
func CancelCloudOrder(c *gin.Context) {
	userId := c.GetInt("id")
	orderId, err := parseCloudIntParam(c, "id")
	if err != nil {
		writeCloudBusinessError(c, http.StatusNotFound, constant.CloudErrCodeNotFound, "The cloud resource was not found")
		return
	}
	order, cancelable, err := model.CancelQueuedCloudInstance(userId, orderId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !cancelable {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeOrderNotCancelable, "The order cannot be cancelled in its current state")
		return
	}
	model.RecordCloudEvent(order.InstanceId, order.Id, constant.CloudEventOrderCanceled, constant.CloudEventActorUser, userId,
		map[string]any{"price_quota": order.PriceQuota})
	common.ApiSuccess(c, gin.H{"order": buildCloudOrderView(order, "")})
}

// --- instances ---

// GetCloudInstances lists the caller's cloud computers.
func GetCloudInstances(c *gin.Context) {
	userId := c.GetInt("id")
	instances, err := model.ListCloudInstancesByUser(userId)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudInstanceViews(instances, nil))
}

// GetCloudInstance returns one cloud computer of the caller.
func GetCloudInstance(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	common.ApiSuccess(c, buildCloudInstanceViewFor(instance, ""))
}

// cloudInstanceAction transitions an instance into a transitional state from
// one of the allowed source states. The power worker executes the actual
// node call; an instance already in a transitional state rejects new actions.
func cloudInstanceAction(c *gin.Context, fromStatuses []string, target string) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	transitioned, err := model.TransitionCloudInstanceIn(instance.Id, fromStatuses, target, map[string]any{
		"last_error":      "",
		"next_attempt_at": int64(0),
	})
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !transitioned {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The instance is not in a state that allows this action")
		return
	}
	wakeCloudPower()
	reloaded, err := model.GetCloudResourceInstance(instance.Id)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudInstanceViewFor(reloaded, ""))
}

// StartCloudInstance asks the power worker to start a stopped cloud computer.
func StartCloudInstance(c *gin.Context) {
	cloudInstanceAction(c, []string{constant.CloudInstanceStatusStopped}, constant.CloudInstanceStatusStarting)
}

// StopCloudInstance asks the power worker to stop a running cloud computer.
func StopCloudInstance(c *gin.Context) {
	cloudInstanceAction(c, []string{constant.CloudInstanceStatusRunning}, constant.CloudInstanceStatusStopping)
}

// RestartCloudInstance asks the power worker to restart a running cloud computer.
func RestartCloudInstance(c *gin.Context) {
	cloudInstanceAction(c, []string{constant.CloudInstanceStatusRunning}, constant.CloudInstanceStatusRestarting)
}

// ResetCloudInstance asks the power worker to rebuild the container from the
// snapshot image while keeping the data volume.
func ResetCloudInstance(c *gin.Context) {
	cloudInstanceAction(c, []string{constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped}, constant.CloudInstanceStatusResetting)
}

// RenewCloudInstance extends a paid cloud computer by one plan duration.
func RenewCloudInstance(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	var req dto.CloudRenewRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	req.ClientRequestId = strings.TrimSpace(req.ClientRequestId)
	if !validCloudClientRequestId(req.ClientRequestId) {
		writeCloudInvalidParams(c)
		return
	}
	order, err := model.RenewCloudInstance(userId, instance.Id, req.ClientRequestId)
	if err != nil {
		var duplicate *model.CloudDuplicateRequestError
		if errors.As(err, &duplicate) {
			answerCloudDuplicateRenewal(c, userId, instance.Id, duplicate.Order)
			return
		}
		writeCloudModelError(c, err)
		return
	}
	reloaded, err := model.GetCloudResourceInstance(instance.Id)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	model.RecordCloudEvent(instance.Id, order.Id, constant.CloudEventRenewed, constant.CloudEventActorUser, userId,
		map[string]any{"price_quota": order.PriceQuota, "expires_at": reloaded.ExpiresAt})
	view := buildCloudInstanceViewFor(reloaded, "")
	common.ApiSuccess(c, dto.CloudPurchaseResult{Order: buildCloudOrderView(order, ""), Instance: &view})
}

func answerCloudDuplicateRenewal(c *gin.Context, userId, instanceId int, order *model.CloudResourceOrder) {
	var instanceView *dto.CloudInstanceView
	if instance, err := model.GetCloudResourceInstance(instanceId); err == nil && instance.UserId == userId {
		view := buildCloudInstanceViewFor(instance, "")
		instanceView = &view
	}
	common.ApiSuccess(c, dto.CloudPurchaseResult{Order: buildCloudOrderView(order, ""), Instance: instanceView})
}

// RenameCloudInstance changes only the display name.
func RenameCloudInstance(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	var req dto.CloudRenameRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	name := strings.TrimSpace(req.Name)
	if name == "" || utf8.RuneCountInString(name) > model.CloudMaxInstanceNameLen {
		writeCloudInvalidParams(c)
		return
	}
	updated, err := model.UpdateCloudInstanceName(instance.Id, userId, name, common.GetTimestamp())
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	if !updated {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The instance cannot be renamed in its current state")
		return
	}
	reloaded, err := model.GetCloudResourceInstance(instance.Id)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventRenamed, constant.CloudEventActorUser, userId, map[string]any{"name": name})
	common.ApiSuccess(c, buildCloudInstanceViewFor(reloaded, ""))
}

// DeleteCloudInstance moves an instance to deleting; the power worker removes
// the container and the data volume, after which the instance is deleted.
func DeleteCloudInstance(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	transitioned, err := model.TransitionCloudInstanceIn(instance.Id,
		[]string{constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped, constant.CloudInstanceStatusExpired},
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
	wakeCloudPower()
	reloaded, err := model.GetCloudResourceInstance(instance.Id)
	if err != nil {
		writeCloudModelError(c, err)
		return
	}
	common.ApiSuccess(c, buildCloudInstanceViewFor(reloaded, ""))
}

// --- shared helpers used by the proxy and admin controllers ---

func parseCloudIntParam(c *gin.Context, name string) (int, error) {
	return parsePositiveInt(c.Param(name))
}

func parsePositiveInt(raw string) (int, error) {
	value := 0
	for _, ch := range raw {
		if ch < '0' || ch > '9' {
			return 0, errors.New("invalid id")
		}
		value = value*10 + int(ch-'0')
		if value > 1<<31-1 {
			return 0, errors.New("invalid id")
		}
	}
	if value <= 0 || raw == "" {
		return 0, errors.New("invalid id")
	}
	return value, nil
}

// cloudNodeSecretConfigured tells whether the node agent connection settings
// are present; proxy calls need the secret to sign tickets and call the node.
func cloudNodeSecretConfigured() bool {
	return cloudresource.ActiveConfig().Configured()
}
