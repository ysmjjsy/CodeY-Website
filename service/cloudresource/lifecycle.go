package cloudresource

import (
	"context"
	"errors"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	coreservice "github.com/QuantumNous/new-api/service"
)

const (
	// cloudMaxProvisionAttempts is the provisioning retry budget before an
	// instance is marked failed and its order refunded.
	cloudMaxProvisionAttempts = 3
	// cloudStuckProvisioningSeconds reclaims instances stuck in provisioning.
	cloudStuckProvisioningSeconds = 600
	// cloudQueueTimeoutSeconds cancels and refunds instances queued this long.
	cloudQueueTimeoutSeconds = 24 * 3600
	cloudReminder3dSeconds   = 3 * 24 * 3600
	cloudReminder1dSeconds   = 24 * 3600
	cloudPowerBatchLimit     = 50
	cloudProvisionBatchLimit = 50
)

func provisionRetryDelay(attempts int) int64 {
	switch attempts {
	case 1:
		return 30
	case 2:
		return 120
	default:
		return 300
	}
}

func deleteRetryDelay(attempts int) int64 {
	delay := int64(30) << min(max(attempts, 0), 4)
	if delay > 300 {
		delay = 300
	}
	return delay
}

// instancePurchasePlan decodes the frozen plan snapshot of the purchase order
// behind an instance. Renewal price, retention and duration always come from
// that snapshot, never from the mutable plan row.
func instancePurchasePlan(instance *model.CloudResourceInstance) (*model.CloudResourcePlan, error) {
	order, err := model.GetCloudResourceOrder(instance.OrderId)
	if err != nil {
		return nil, err
	}
	return order.GetPlanSnapshot()
}

func nodeClientForInstance(instance *model.CloudResourceInstance) (*NodeClient, error) {
	if instance.NodeId <= 0 {
		return nil, errors.New("instance has no node assigned")
	}
	node, err := model.GetCloudNode(instance.NodeId)
	if err != nil {
		return nil, err
	}
	return NewNodeClient(node.ApiUrl, activeConfig.NodeSecret), nil
}

// assignNode picks the first enabled node with spare capacity, where usage is
// counted from the database (every unfinished instance occupies a slot).
func assignNode(instance *model.CloudResourceInstance) (*model.CloudNode, error) {
	nodes, err := model.ListEnabledCloudNodes()
	if err != nil {
		return nil, err
	}
	for i := range nodes {
		node := &nodes[i]
		if node.Capacity <= 0 {
			continue
		}
		usage, err := model.CountCloudNodeUsage(node.Id)
		if err != nil {
			return nil, err
		}
		if int(usage) >= node.Capacity {
			continue
		}
		result := model.DB.Model(&model.CloudResourceInstance{}).
			Where("id = ? AND node_id = 0", instance.Id).
			Update("node_id", node.Id)
		if result.Error != nil {
			return nil, result.Error
		}
		if result.RowsAffected == 0 {
			// Another worker assigned it first; reload.
			reloaded, err := model.GetCloudResourceInstance(instance.Id)
			if err != nil {
				return nil, err
			}
			instance.NodeId = reloaded.NodeId
			if instance.NodeId == 0 {
				return nil, nil
			}
			return model.GetCloudNode(instance.NodeId)
		}
		instance.NodeId = node.Id
		return node, nil
	}
	return nil, nil
}

// runningUpdates builds the extra columns for the first or renewed transition
// into running: the clock starts the first time an instance runs, so queue
// time is never charged against the plan duration.
func runningUpdates(instance *model.CloudResourceInstance, plan *model.CloudResourcePlan, now int64) map[string]any {
	updates := map[string]any{"last_error": "", "next_attempt_at": int64(0)}
	if instance.FirstRunningAt == 0 {
		updates["first_running_at"] = now
		if plan != nil && plan.DurationSeconds > 0 {
			updates["expires_at"] = now + plan.DurationSeconds
		}
	}
	return updates
}

// --- provisioning ---

// ProvisionSummary counts what one provisioning sweep achieved.
type ProvisionSummary struct {
	Provisioned int `json:"provisioned"`
	Retried     int `json:"retried"`
	Failed      int `json:"failed"`
	Queued      int `json:"queued"`
}

// HasCloudProvisionWork reports whether the provisioning handler has anything
// due right now.
func HasCloudProvisionWork(now int64) bool {
	return model.HasCloudProvisioningWork(now, now-cloudStuckProvisioningSeconds)
}

// RunProvisionSweep drives queued and stuck-provisioning instances one step:
// assign a node, create the container, or record a retry/failure.
func RunProvisionSweep(ctx context.Context, now int64) (ProvisionSummary, error) {
	var summary ProvisionSummary
	if !activeConfig.Configured() {
		return summary, nil
	}
	candidates, err := model.ListCloudProvisioningCandidates(now, now-cloudStuckProvisioningSeconds, cloudProvisionBatchLimit)
	if err != nil {
		return summary, err
	}
	for i := range candidates {
		if ctx.Err() != nil {
			return summary, ctx.Err()
		}
		outcome := provisionOne(ctx, &candidates[i], now)
		switch outcome {
		case "provisioned":
			summary.Provisioned++
		case "retried":
			summary.Retried++
		case "failed":
			summary.Failed++
		default:
			summary.Queued++
		}
	}
	return summary, nil
}

func provisionOne(ctx context.Context, instance *model.CloudResourceInstance, now int64) string {
	plan, err := instancePurchasePlan(instance)
	if err != nil || plan == nil {
		logCloud("failed to load plan snapshot for cloud instance provisioning", err)
		return "queued"
	}
	if instance.Attempts >= cloudMaxProvisionAttempts {
		failProvision(instance, "provisioning attempts exhausted")
		return "failed"
	}
	if instance.NodeId <= 0 {
		node, err := assignNode(instance)
		if err != nil {
			logCloud("failed to assign a node while provisioning cloud instance", err)
			return "queued"
		}
		if node == nil {
			return "queued"
		}
	}
	nodeClient, err := nodeClientForInstance(instance)
	if err != nil {
		logCloud("failed to resolve node client while provisioning cloud instance", err)
		return "queued"
	}
	attempts := instance.Attempts + 1
	claimed, err := model.TransitionCloudInstanceIn(instance.Id,
		[]string{constant.CloudInstanceStatusQueued, constant.CloudInstanceStatusProvisioning},
		constant.CloudInstanceStatusProvisioning,
		map[string]any{"attempts": attempts, "next_attempt_at": int64(0)})
	if err != nil {
		logCloud("failed to claim cloud instance for provisioning", err)
		return "queued"
	}
	if !claimed {
		return "queued"
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventProvisionStarted, constant.CloudEventActorSystem, 0,
		map[string]any{"attempt": attempts})
	handler, ok := ResourceHandlerFor(plan.ResourceType)
	if !ok {
		return handleProvisionFailure(instance, attempts, now, "unsupported resource type: "+plan.ResourceType)
	}
	if err := handler.Provision(ctx, nodeClient, instance, plan); err != nil {
		return handleProvisionFailure(instance, attempts, now, err.Error())
	}
	updates := runningUpdates(instance, plan, now)
	transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusProvisioning, constant.CloudInstanceStatusRunning, updates)
	if err != nil {
		logCloud("failed to mark cloud instance running", err)
		return "queued"
	}
	if transitioned {
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventRunning, constant.CloudEventActorSystem, 0, nil)
		return "provisioned"
	}
	return "queued"
}

func handleProvisionFailure(instance *model.CloudResourceInstance, attempts int, now int64, message string) string {
	if attempts >= cloudMaxProvisionAttempts {
		failProvision(instance, message)
		return "failed"
	}
	nextAttemptAt := now + provisionRetryDelay(attempts)
	if _, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusProvisioning, constant.CloudInstanceStatusQueued, map[string]any{
		"next_attempt_at": nextAttemptAt,
		"last_error":      message,
	}); err != nil {
		logCloud("failed to schedule cloud instance provisioning retry", err)
		return "queued"
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventProvisionFailed, constant.CloudEventActorSystem, 0,
		map[string]any{"attempt": attempts, "error": message, "next_attempt_at": nextAttemptAt})
	coreservice.EnqueueSystemTask(model.SystemTaskTypeCloudProvision, nil)
	return "retried"
}

func failProvision(instance *model.CloudResourceInstance, message string) {
	transitioned, err := model.TransitionCloudInstanceIn(instance.Id,
		[]string{constant.CloudInstanceStatusQueued, constant.CloudInstanceStatusProvisioning},
		constant.CloudInstanceStatusFailed,
		map[string]any{"last_error": message, "next_attempt_at": int64(0)})
	if err != nil {
		logCloud("failed to mark cloud instance failed", err)
		return
	}
	if !transitioned {
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventProvisionFailed, constant.CloudEventActorSystem, 0,
		map[string]any{"error": message, "terminal": true})
	if _, _, err := model.RefundCloudOrder(instance.OrderId, "provisioning failed"); err != nil {
		logCloud("failed to refund cloud order after provisioning failure", err)
	}
}

// CompleteCloudStart moves an instance from starting to running once the node
// reports its desktop ready, stamping the first-run clock and expiry the same
// way the power worker does. Callers use it after a synchronous auto_start
// wait; a concurrent power-worker completion simply makes it a no-op.
func CompleteCloudStart(instanceId int, now int64) (bool, error) {
	instance, err := model.GetCloudResourceInstance(instanceId)
	if err != nil {
		return false, err
	}
	plan, planErr := instancePurchasePlan(instance)
	if planErr != nil {
		logCloud(common.LogText("failed to load plan snapshot while completing start of instance %d", instanceId), planErr)
	}
	return model.TransitionCloudInstance(instanceId, constant.CloudInstanceStatusStarting, constant.CloudInstanceStatusRunning, runningUpdates(instance, plan, now))
}

// --- power and reset ---

// PowerSummary counts what one power sweep achieved.
type PowerSummary struct {
	Completed int `json:"completed"`
	Failed    int `json:"failed"`
	Deleted   int `json:"deleted"`
}

// HasCloudPowerWork reports whether any transitional instance is waiting.
func HasCloudPowerWork(now int64) bool {
	return model.HasCloudPowerWork(now)
}

// RunPowerSweep executes the transitional states: starting, stopping,
// restarting, resetting and deleting. Each call is conditional on the state
// the worker observed, so concurrent user actions cannot double-apply.
func RunPowerSweep(ctx context.Context, now int64) (PowerSummary, error) {
	var summary PowerSummary
	if !activeConfig.Configured() {
		return summary, nil
	}
	candidates, err := model.ListCloudPowerCandidates(now, cloudPowerBatchLimit)
	if err != nil {
		return summary, err
	}
	for i := range candidates {
		if ctx.Err() != nil {
			return summary, ctx.Err()
		}
		switch candidates[i].Status {
		case constant.CloudInstanceStatusStarting:
			runPowerTransition(ctx, &candidates[i], now, constant.CloudInstanceStatusRunning, "start", &summary)
		case constant.CloudInstanceStatusStopping:
			runPowerTransition(ctx, &candidates[i], now, constant.CloudInstanceStatusStopped, "stop", &summary)
		case constant.CloudInstanceStatusRestarting:
			runPowerTransition(ctx, &candidates[i], now, constant.CloudInstanceStatusRunning, "restart", &summary)
		case constant.CloudInstanceStatusResetting:
			runPowerTransition(ctx, &candidates[i], now, constant.CloudInstanceStatusRunning, "reset", &summary)
		case constant.CloudInstanceStatusDeleting:
			runDeleteTransition(ctx, &candidates[i], now, &summary)
		}
	}
	return summary, nil
}

func runPowerTransition(ctx context.Context, instance *model.CloudResourceInstance, now int64, successStatus, action string, summary *PowerSummary) {
	nodeClient, err := nodeClientForInstance(instance)
	if err != nil {
		applyPowerFallback(instance, nil, action, err.Error(), now, summary)
		return
	}
	handler, plan, handlerErr := handlerForInstance(instance)
	if handlerErr != nil {
		applyPowerFallback(instance, nil, action, handlerErr.Error(), now, summary)
		return
	}
	var actionErr error
	switch action {
	case "start":
		actionErr = handler.Start(ctx, nodeClient, instance)
	case "stop":
		actionErr = handler.Stop(ctx, nodeClient, instance)
	case "restart":
		actionErr = handler.Restart(ctx, nodeClient, instance)
	case "reset":
		actionErr = handler.Reset(ctx, nodeClient, instance)
	}
	if actionErr != nil {
		state, stateErr := handler.Inspect(ctx, nodeClient, instance)
		if stateErr != nil {
			state = nil
		}
		applyPowerFallback(instance, state, action, actionErr.Error(), now, summary)
		return
	}
	var updates map[string]any
	switch successStatus {
	case constant.CloudInstanceStatusRunning:
		updates = runningUpdates(instance, plan, now)
	default:
		updates = map[string]any{"last_error": "", "next_attempt_at": int64(0)}
	}
	transitioned, err := model.TransitionCloudInstance(instance.Id, instance.Status, successStatus, updates)
	if err != nil {
		logCloud("failed to record power transition", err)
		return
	}
	if !transitioned {
		return
	}
	eventType := constant.CloudEventRunning
	if successStatus == constant.CloudInstanceStatusStopped {
		eventType = constant.CloudEventStopped
	}
	if action == "reset" {
		eventType = constant.CloudEventReset
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, eventType, constant.CloudEventActorSystem, 0,
		map[string]any{"action": action})
	summary.Completed++
}

// applyPowerFallback returns a transitional instance to a stable state after a
// failed node call. The fallback prefers the container's observed power state
// when the agent could report it.
func applyPowerFallback(instance *model.CloudResourceInstance, state *ComputerState, action, message string, now int64, summary *PowerSummary) {
	fallback := constant.CloudInstanceStatusStopped
	if action == "stop" {
		fallback = constant.CloudInstanceStatusRunning
	}
	if action == "start" || action == "stop" {
		fallback = ""
		if action == "start" {
			fallback = constant.CloudInstanceStatusStopped
		} else {
			fallback = constant.CloudInstanceStatusRunning
		}
	}
	if state != nil {
		if state.Running {
			fallback = constant.CloudInstanceStatusRunning
		} else {
			fallback = constant.CloudInstanceStatusStopped
		}
	}
	updates := map[string]any{"last_error": message, "next_attempt_at": int64(0)}
	if fallback == constant.CloudInstanceStatusRunning {
		plan, planErr := instancePurchasePlan(instance)
		if planErr == nil {
			for key, value := range runningUpdates(instance, plan, now) {
				updates[key] = value
			}
		}
	}
	updates["last_error"] = message
	if _, err := model.TransitionCloudInstance(instance.Id, instance.Status, fallback, updates); err != nil {
		logCloud("failed to apply power transition fallback", err)
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
		map[string]any{"action": action, "error": message, "fallback": fallback})
	summary.Failed++
}

func runDeleteTransition(ctx context.Context, instance *model.CloudResourceInstance, now int64, summary *PowerSummary) {
	nodeClient, err := nodeClientForInstance(instance)
	if err != nil {
		scheduleDeleteRetry(instance, now, err.Error())
		summary.Failed++
		return
	}
	handler, _, handlerErr := handlerForInstance(instance)
	if handlerErr != nil {
		scheduleDeleteRetry(instance, now, handlerErr.Error())
		summary.Failed++
		return
	}
	if err := handler.Delete(ctx, nodeClient, instance); err != nil {
		scheduleDeleteRetry(instance, now, err.Error())
		summary.Failed++
		return
	}
	transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusDeleting, constant.CloudInstanceStatusDeleted,
		map[string]any{"last_error": "", "next_attempt_at": int64(0)})
	if err != nil {
		logCloud("failed to mark cloud instance deleted", err)
		return
	}
	if transitioned {
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventDeleted, constant.CloudEventActorSystem, 0, nil)
		summary.Deleted++
	}
}

func scheduleDeleteRetry(instance *model.CloudResourceInstance, now int64, message string) {
	attempts := instance.Attempts + 1
	nextAttemptAt := now + deleteRetryDelay(attempts)
	result := model.DB.Model(&model.CloudResourceInstance{}).
		Where("id = ? AND status = ?", instance.Id, constant.CloudInstanceStatusDeleting).
		Updates(map[string]any{
			"attempts":        attempts,
			"next_attempt_at": nextAttemptAt,
			"last_error":      message,
			"updated_at":      now,
		})
	if result.Error != nil {
		logCloud("failed to schedule cloud instance delete retry", result.Error)
		return
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
		map[string]any{"action": "delete", "error": message, "next_attempt_at": nextAttemptAt})
}

// --- expiry ---

// HasCloudExpiryWork reports whether any expiry, retention, queue-timeout or
// reminder deadline is due. The scheduler only creates expiry task rows while
// something is due, so an idle site writes no history rows.
func HasCloudExpiryWork(now int64) bool {
	checks := []func(int64, int) ([]model.CloudResourceInstance, error){
		model.ListOverdueCloudInstances,
		model.ListExpiredCloudInstances,
		model.ListCloudReminderCandidates,
		model.ListQueuedCloudTimeoutCandidates,
	}
	for _, list := range checks {
		items, err := list(now, 1)
		if err != nil {
			logCloud(common.LogText("cloud resource: failed to check expiry work"), err)
			return false
		}
		if len(items) > 0 {
			return true
		}
	}
	return false
}

// ExpirySummary counts what one expiry sweep achieved.
type ExpirySummary struct {
	Expired  int `json:"expired"`
	Deleting int `json:"deleting"`
	Canceled int `json:"canceled"`
	Reminded int `json:"reminded"`
}

// RunExpirySweep enforces deadlines: stop on expiry, delete once the retention
// window (from the plan snapshot) is over, cancel and refund queued instances
// past the queue timeout, and send the 3-day / 1-day reminders.
func RunExpirySweep(ctx context.Context, now int64) (ExpirySummary, error) {
	var summary ExpirySummary

	overdue, err := model.ListOverdueCloudInstances(now, 200)
	if err != nil {
		return summary, err
	}
	for i := range overdue {
		if ctx.Err() != nil {
			return summary, ctx.Err()
		}
		if expireInstance(ctx, &overdue[i], now) {
			summary.Expired++
		}
	}

	expired, err := model.ListExpiredCloudInstances(now, 200)
	if err != nil {
		return summary, err
	}
	for i := range expired {
		if ctx.Err() != nil {
			return summary, ctx.Err()
		}
		instance := &expired[i]
		plan, planErr := instancePurchasePlan(instance)
		if planErr != nil || plan == nil {
			logCloud(common.LogText("cloud resource: failed to load plan snapshot for expired instance %d", instance.Id), planErr)
			continue
		}
		retentionSeconds := int64(max(plan.RetentionDays, 0)) * 86400
		if instance.ExpiresAt+retentionSeconds > now {
			continue
		}
		transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusExpired, constant.CloudInstanceStatusDeleting,
			map[string]any{"next_attempt_at": now, "attempts": 0})
		if err != nil {
			return summary, err
		}
		if transitioned {
			model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventDeleted, constant.CloudEventActorSystem, 0,
				map[string]any{"step": "retention_expired"})
			summary.Deleting++
			coreservice.EnqueueSystemTask(model.SystemTaskTypeCloudPower, nil)
		}
	}

	queued, err := model.ListQueuedCloudTimeoutCandidates(now, 200)
	if err != nil {
		return summary, err
	}
	for i := range queued {
		if ctx.Err() != nil {
			return summary, ctx.Err()
		}
		if cancelTimedOutQueuedInstance(&queued[i], now) {
			summary.Canceled++
		}
	}

	reminders, err := model.ListCloudReminderCandidates(now, 200)
	if err != nil {
		return summary, err
	}
	for i := range reminders {
		if checkAndSendReminder(&reminders[i], now) {
			summary.Reminded++
		}
	}
	return summary, nil
}

func cancelTimedOutQueuedInstance(instance *model.CloudResourceInstance, now int64) bool {
	transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusQueued, constant.CloudInstanceStatusCanceled,
		map[string]any{"last_error": "queue timeout", "next_attempt_at": int64(0)})
	if err != nil {
		logCloud("failed to cancel timed out queued cloud instance", err)
		return false
	}
	if !transitioned {
		return false
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventOrderCanceled, constant.CloudEventActorSystem, 0,
		map[string]any{"reason": "queue_timeout"})
	if _, _, err := model.RefundCloudOrder(instance.OrderId, "queue timeout"); err != nil {
		logCloud("failed to refund timed out queued cloud order", err)
	}
	return true
}

func expireInstance(ctx context.Context, instance *model.CloudResourceInstance, now int64) bool {
	wasRunning := instance.Status == constant.CloudInstanceStatusRunning
	transitioned, err := model.TransitionCloudInstance(instance.Id, instance.Status, constant.CloudInstanceStatusExpired, map[string]any{})
	if err != nil {
		logCloud("failed to expire cloud instance", err)
		return false
	}
	if !transitioned {
		return false
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventExpired, constant.CloudEventActorSystem, 0, nil)
	if wasRunning {
		if nodeClient, err := nodeClientForInstance(instance); err == nil {
			handler, _, handlerErr := handlerForInstance(instance)
			if handlerErr != nil {
				logCloud("failed to resolve resource handler while stopping expired cloud instance", handlerErr)
			} else {
				stopCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
				defer cancel()
				if stopErr := handler.Stop(stopCtx, nodeClient, instance); stopErr != nil {
					logCloud("failed to stop expired cloud instance container", stopErr)
				}
			}
		}
	}
	return true
}

// checkAndSendReminder records and sends at most one 3-day reminder and one
// 1-day reminder per expiry window. Renewal resets both markers.
func checkAndSendReminder(instance *model.CloudResourceInstance, now int64) bool {
	remaining := instance.ExpiresAt - now
	if remaining > cloudReminder3dSeconds {
		return false
	}
	if remaining <= cloudReminder1dSeconds {
		if instance.Reminded1dAt != 0 {
			return false
		}
		updates := map[string]any{"reminded_1d_at": now, "updated_at": now}
		if instance.Reminded3dAt == 0 {
			updates["reminded_3d_at"] = now
		}
		result := model.DB.Model(&model.CloudResourceInstance{}).
			Where("id = ? AND reminded_1d_at = 0", instance.Id).Updates(updates)
		if result.Error != nil || result.RowsAffected == 0 {
			return false
		}
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReminder1d, constant.CloudEventActorSystem, 0, nil)
		notifyCloudExpiring(instance, 1)
		return true
	}
	if instance.Reminded3dAt != 0 {
		return false
	}
	result := model.DB.Model(&model.CloudResourceInstance{}).
		Where("id = ? AND reminded_3d_at = 0", instance.Id).
		Updates(map[string]any{"reminded_3d_at": now, "updated_at": now})
	if result.Error != nil || result.RowsAffected == 0 {
		return false
	}
	model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReminder3d, constant.CloudEventActorSystem, 0, nil)
	notifyCloudExpiring(instance, 3)
	return true
}
