package model

import (
	"errors"
	"fmt"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"

	"gorm.io/gorm"
)

var (
	ErrCloudPlanNotFound         = errors.New("the cloud resource plan does not exist")
	ErrCloudPlanUnavailable      = errors.New("this cloud resource plan is not available")
	ErrCloudInsufficientBalance  = errors.New("insufficient balance for this cloud resource")
	ErrCloudFreeLimitReached     = errors.New("you already have an active free cloud computer")
	ErrCloudOrderNotFound        = errors.New("the cloud resource order does not exist")
	ErrCloudOrderNotPending      = errors.New("the order is not waiting for review")
	ErrCloudOrderNotCancelable   = errors.New("the order cannot be cancelled in its current state")
	ErrCloudInstanceNotFound     = errors.New("the cloud computer does not exist")
	ErrCloudInstanceInvalidState = errors.New("the instance is not in a state that allows this action")
	ErrCloudPlanNotRenewable     = errors.New("this plan does not support renewal")
	ErrCloudPriceOutOfRange      = errors.New("the price is out of range")
	ErrCloudInstanceNameTooLong  = errors.New("the instance name is too long")
)

// CloudDuplicateRequestError reports that client_request_id was already used.
// It carries the original order so the caller can answer the retry with the
// same result instead of a failure.
type CloudDuplicateRequestError struct {
	Order *CloudResourceOrder
}

func (err *CloudDuplicateRequestError) Error() string {
	return "the client request id was already used"
}

// CloudMaxInstanceNameLen bounds operator- and user-supplied instance names.
const CloudMaxInstanceNameLen = 64

// cloudFreeActiveStatuses are the instance statuses that count against the
// one-free-computer-per-user limit. failed/canceled/deleted do not count, so
// a user whose free computer died may apply again.
var cloudFreeActiveStatuses = []string{
	constant.CloudInstanceStatusQueued,
	constant.CloudInstanceStatusProvisioning,
	constant.CloudInstanceStatusRunning,
	constant.CloudInstanceStatusStopped,
	constant.CloudInstanceStatusStarting,
	constant.CloudInstanceStatusStopping,
	constant.CloudInstanceStatusRestarting,
	constant.CloudInstanceStatusResetting,
	constant.CloudInstanceStatusExpired,
	constant.CloudInstanceStatusDeleting,
}

func cloudNow() int64 {
	return common.GetTimestamp()
}

// countActiveFreeUsageTx counts, inside the purchase transaction, how many
// free cloud computers the user already holds: live instances plus purchase
// orders still waiting for review. The user row lock serializes this check
// against concurrent purchases of the same user.
func countActiveFreeUsageTx(tx *gorm.DB, userId int) (int64, error) {
	var instances int64
	if err := tx.Model(&CloudResourceInstance{}).
		Where("user_id = ? AND is_free = ? AND status IN ?", userId, true, cloudFreeActiveStatuses).
		Count(&instances).Error; err != nil {
		return 0, err
	}
	var pendingOrders int64
	if err := tx.Model(&CloudResourceOrder{}).
		Joins("JOIN cloud_resource_plans ON cloud_resource_plans.id = cloud_resource_orders.plan_id").
		Where("cloud_resource_orders.user_id = ? AND cloud_resource_orders.kind = ? AND cloud_resource_orders.status = ? AND cloud_resource_plans.billing_type = ?",
			userId, constant.CloudOrderKindPurchase, constant.CloudOrderStatusPendingReview, constant.CloudPlanBillingFree).
		Count(&pendingOrders).Error; err != nil {
		return 0, err
	}
	return instances + pendingOrders, nil
}

func cloudSnapshotPlan(plan *CloudResourcePlan) (string, error) {
	data, err := common.Marshal(plan)
	if err != nil {
		return "", err
	}
	return string(data), nil
}

func newCloudInstanceTx(tx *gorm.DB, order *CloudResourceOrder, userId int, name string, now int64) (*CloudResourceInstance, error) {
	plan, err := order.GetPlanSnapshot()
	if err != nil {
		return nil, err
	}
	isFree := false
	if plan != nil {
		isFree = plan.BillingType == constant.CloudPlanBillingFree
	}
	if name == "" {
		if plan != nil && plan.Name != "" {
			name = plan.Name
		} else {
			name = "cloud computer"
		}
	}
	instance := &CloudResourceInstance{
		UserId:    userId,
		OrderId:   order.Id,
		PlanId:    order.PlanId,
		Name:      name,
		IsFree:    isFree,
		Status:    constant.CloudInstanceStatusQueued,
		CreatedAt: now,
		UpdatedAt: now,
	}
	if err := tx.Create(instance).Error; err != nil {
		return nil, err
	}
	if err := tx.Model(&CloudResourceOrder{}).Where("id = ?", order.Id).
		Update("instance_id", instance.Id).Error; err != nil {
		return nil, err
	}
	order.InstanceId = instance.Id
	return instance, nil
}

// PurchaseCloudResource debits the wallet and creates the order — and, when no
// review is required, the queued instance — in one transaction, mirroring
// PurchaseTokenPackage: lock the plan row, lock the user row, check balance
// and the free-computer limit, conditional debit, then rows. The Redis quota
// cache moves only after commit.
func PurchaseCloudResource(userId, planId int, name, clientRequestId string) (*CloudResourceOrder, *CloudResourceInstance, error) {
	if userId <= 0 || planId <= 0 || clientRequestId == "" {
		return nil, nil, ErrCloudPlanNotFound
	}
	if len(name) > CloudMaxInstanceNameLen {
		return nil, nil, ErrCloudInstanceNameTooLong
	}
	var order *CloudResourceOrder
	var instance *CloudResourceInstance
	planName := ""
	priceQuota := int64(0)
	err := DB.Transaction(func(tx *gorm.DB) error {
		var buyer User
		if err := lockForUpdate(tx).Where("id = ?", userId).First(&buyer).Error; err != nil {
			return err
		}
		// The user row lock serializes this user's purchases, so a retried
		// client_request_id either sees the committed original or cannot exist yet.
		var existing CloudResourceOrder
		lookupErr := tx.Where("user_id = ? AND client_request_id = ?", userId, clientRequestId).First(&existing).Error
		if lookupErr == nil {
			return &CloudDuplicateRequestError{Order: &existing}
		}
		if !errors.Is(lookupErr, gorm.ErrRecordNotFound) {
			return lookupErr
		}
		var plan CloudResourcePlan
		if err := lockForUpdate(tx).Where("id = ?", planId).First(&plan).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrCloudPlanNotFound
			}
			return err
		}
		if plan.Status != constant.CloudPlanStatusListed || plan.DeletedAt != 0 {
			return ErrCloudPlanUnavailable
		}
		if plan.BillingType == constant.CloudPlanBillingFree {
			if plan.PriceQuota != 0 {
				return ErrCloudPriceOutOfRange
			}
			active, err := countActiveFreeUsageTx(tx, userId)
			if err != nil {
				return err
			}
			if active >= 1 {
				return ErrCloudFreeLimitReached
			}
		} else {
			if plan.PriceQuota <= 0 || plan.PriceQuota > common.MaxWalletQuota {
				return ErrCloudPriceOutOfRange
			}
			if int64(buyer.Quota) < plan.PriceQuota {
				return ErrCloudInsufficientBalance
			}
		}
		now := cloudNow()
		if plan.PriceQuota > 0 {
			if err := tx.Model(&User{}).Where("id = ?", userId).
				Update("quota", gorm.Expr("quota - ?", plan.PriceQuota)).Error; err != nil {
				return err
			}
		}
		snapshot, err := cloudSnapshotPlan(&plan)
		if err != nil {
			return err
		}
		status := constant.CloudOrderStatusApproved
		if plan.ReviewRequired {
			status = constant.CloudOrderStatusPendingReview
		}
		order = &CloudResourceOrder{
			TradeNo:         fmt.Sprintf("CR%d%s%d", userId, common.GetRandomString(6), time.Now().UnixNano()),
			UserId:          userId,
			PlanId:          plan.Id,
			Kind:            constant.CloudOrderKindPurchase,
			PlanSnapshot:    snapshot,
			PriceQuota:      plan.PriceQuota,
			ClientRequestId: clientRequestId,
			Status:          status,
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		if err := tx.Create(order).Error; err != nil {
			return err
		}
		if status == constant.CloudOrderStatusApproved {
			created, err := newCloudInstanceTx(tx, order, userId, name, now)
			if err != nil {
				return err
			}
			instance = created
		}
		planName = plan.Name
		priceQuota = plan.PriceQuota
		return nil
	})
	if err != nil {
		var duplicate *CloudDuplicateRequestError
		if errors.As(err, &duplicate) {
			return duplicate.Order, nil, err
		}
		return nil, nil, err
	}
	if priceQuota > 0 {
		if cacheErr := cacheDecrUserQuota(userId, priceQuota); cacheErr != nil {
			common.SysLog(common.LogText("failed to decrease user quota cache after cloud resource purchase: %s", cacheErr.Error()))
		}
		RecordLog(userId, LogTypeTopup, common.NewMessage("Cloud resource purchased, plan: {{plan}}, price: {{price}}, quota: {{quota}}", map[string]any{
			"plan":  planName,
			"price": float64(priceQuota) / common.QuotaPerUnit,
			"quota": priceQuota,
		}))
	}
	return order, instance, nil
}

// creditCloudRefundTx is the refund half of every cloud money movement: the
// conditional order update plus a direct quota increment on the user row. It
// never uses IncreaseUserQuota because batch update mode would queue the
// credit outside this transaction. Returns false when the order was no longer
// in a refundable state (already handled).
func creditCloudRefundTx(tx *gorm.DB, orderId, userId int, priceQuota int64, fromStatuses []string, targetStatus string, now int64) (bool, error) {
	result := tx.Model(&CloudResourceOrder{}).
		Where("id = ? AND status IN ?", orderId, fromStatuses).
		Updates(map[string]any{
			"status":      targetStatus,
			"refunded_at": now,
			"updated_at":  now,
		})
	if result.Error != nil {
		return false, result.Error
	}
	if result.RowsAffected == 0 {
		return false, nil
	}
	if priceQuota <= 0 {
		return true, nil
	}
	if err := tx.Model(&User{}).Where("id = ?", userId).
		Update("quota", gorm.Expr("quota + ?", priceQuota)).Error; err != nil {
		return false, err
	}
	return true, nil
}

// CloudRefundResult reports a refund that was committed so the caller can
// sync the cache, log, and notify outside the transaction.
type CloudRefundResult struct {
	OrderId    int
	UserId     int
	PriceQuota int64
	PlanName   string
	Reason     string
}

// RefundCloudOrder refunds one order exactly once. Callers use it for
// provisioning failure, queue cancellation, queue timeout and manual refunds.
func RefundCloudOrder(orderId int, reason string) (*CloudRefundResult, bool, error) {
	var result *CloudRefundResult
	err := DB.Transaction(func(tx *gorm.DB) error {
		var order CloudResourceOrder
		if err := lockForUpdate(tx).Where("id = ?", orderId).First(&order).Error; err != nil {
			return err
		}
		now := cloudNow()
		credited, err := creditCloudRefundTx(tx, order.Id, order.UserId, order.PriceQuota,
			[]string{constant.CloudOrderStatusApproved, constant.CloudOrderStatusPendingReview},
			constant.CloudOrderStatusRefunded, now)
		if err != nil {
			return err
		}
		if !credited {
			return nil
		}
		plan, err := order.GetPlanSnapshot()
		if err != nil {
			return err
		}
		planName := ""
		if plan != nil {
			planName = plan.Name
		}
		result = &CloudRefundResult{
			OrderId:    order.Id,
			UserId:     order.UserId,
			PriceQuota: order.PriceQuota,
			PlanName:   planName,
			Reason:     reason,
		}
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	if result == nil {
		return nil, false, nil
	}
	// Free orders never moved quota, so they skip both the cache sync and the
	// quota log entry, matching the purchase path.
	if result.PriceQuota > 0 {
		syncCreditUserQuotaCache(result.UserId, int(result.PriceQuota), "cloud resource refund")
		RecordLog(result.UserId, LogTypeRefund, common.NewMessage("Cloud resource refunded, plan: {{plan}}, price: {{price}}, quota: {{quota}}, reason: {{reason}}", map[string]any{
			"plan":   result.PlanName,
			"price":  float64(result.PriceQuota) / common.QuotaPerUnit,
			"quota":  result.PriceQuota,
			"reason": reason,
		}))
	}
	return result, true, nil
}

// RenewCloudInstance extends one paid instance with a renewal order. The
// renewal order is never reviewed: payment and approval are one step, so the
// extension lands in the same transaction.
func RenewCloudInstance(userId, instanceId int, clientRequestId string) (*CloudResourceOrder, error) {
	if userId <= 0 || instanceId <= 0 || clientRequestId == "" {
		return nil, ErrCloudInstanceNotFound
	}
	var order *CloudResourceOrder
	planName := ""
	priceQuota := int64(0)
	err := DB.Transaction(func(tx *gorm.DB) error {
		var buyer User
		if err := lockForUpdate(tx).Where("id = ?", userId).First(&buyer).Error; err != nil {
			return err
		}
		var existing CloudResourceOrder
		lookupErr := tx.Where("user_id = ? AND client_request_id = ?", userId, clientRequestId).First(&existing).Error
		if lookupErr == nil {
			return &CloudDuplicateRequestError{Order: &existing}
		}
		if !errors.Is(lookupErr, gorm.ErrRecordNotFound) {
			return lookupErr
		}
		var instance CloudResourceInstance
		if err := lockForUpdate(tx).Where("id = ?", instanceId).First(&instance).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrCloudInstanceNotFound
			}
			return err
		}
		if instance.UserId != userId {
			return ErrCloudInstanceNotFound
		}
		switch instance.Status {
		case constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped, constant.CloudInstanceStatusExpired:
		default:
			return ErrCloudInstanceInvalidState
		}
		if instance.IsFree {
			return ErrCloudPlanNotRenewable
		}
		var purchaseOrder CloudResourceOrder
		if err := tx.Where("id = ?", instance.OrderId).First(&purchaseOrder).Error; err != nil {
			return err
		}
		plan, err := purchaseOrder.GetPlanSnapshot()
		if err != nil {
			return err
		}
		if plan == nil || plan.DurationSeconds <= 0 {
			return ErrCloudPlanNotRenewable
		}
		now := cloudNow()
		if instance.Status == constant.CloudInstanceStatusExpired {
			// §6.4: an expired computer can be renewed only during its
			// retention window; once that window has passed the expiry
			// worker owns the instance and deletion is imminent.
			retentionSeconds := int64(max(plan.RetentionDays, 0)) * 86400
			if instance.ExpiresAt > 0 && now > instance.ExpiresAt+retentionSeconds {
				return ErrCloudInstanceInvalidState
			}
		}
		if plan.PriceQuota <= 0 || plan.PriceQuota > common.MaxWalletQuota {
			return ErrCloudPriceOutOfRange
		}
		if int64(buyer.Quota) < plan.PriceQuota {
			return ErrCloudInsufficientBalance
		}
		if err := tx.Model(&User{}).Where("id = ?", userId).
			Update("quota", gorm.Expr("quota - ?", plan.PriceQuota)).Error; err != nil {
			return err
		}
		snapshot, err := cloudSnapshotPlan(plan)
		if err != nil {
			return err
		}
		order = &CloudResourceOrder{
			TradeNo:         fmt.Sprintf("CR%d%s%d", userId, common.GetRandomString(6), time.Now().UnixNano()),
			UserId:          userId,
			PlanId:          purchaseOrder.PlanId,
			InstanceId:      instance.Id,
			Kind:            constant.CloudOrderKindRenewal,
			PlanSnapshot:    snapshot,
			PriceQuota:      plan.PriceQuota,
			ClientRequestId: clientRequestId,
			Status:          constant.CloudOrderStatusApproved,
			CreatedAt:       now,
			UpdatedAt:       now,
		}
		if err := tx.Create(order).Error; err != nil {
			return err
		}
		// Renewal extends from the current deadline, or from now when the
		// deadline already passed, so retention-period renewals never buy
		// time that has already elapsed.
		base := instance.ExpiresAt
		if base < now {
			base = now
		}
		updates := map[string]any{
			"expires_at":     base + plan.DurationSeconds,
			"reminded_3d_at": 0,
			"reminded_1d_at": 0,
			"updated_at":     now,
		}
		if instance.Status == constant.CloudInstanceStatusExpired {
			updates["status"] = constant.CloudInstanceStatusStopped
		}
		if err := tx.Model(&CloudResourceInstance{}).Where("id = ?", instance.Id).Updates(updates).Error; err != nil {
			return err
		}
		planName = plan.Name
		priceQuota = plan.PriceQuota
		return nil
	})
	if err != nil {
		var duplicate *CloudDuplicateRequestError
		if errors.As(err, &duplicate) {
			return duplicate.Order, err
		}
		return nil, err
	}
	if priceQuota > 0 {
		if cacheErr := cacheDecrUserQuota(userId, priceQuota); cacheErr != nil {
			common.SysLog(common.LogText("failed to decrease user quota cache after cloud renewal: %s", cacheErr.Error()))
		}
		RecordLog(userId, LogTypeTopup, common.NewMessage("Cloud resource renewed, plan: {{plan}}, price: {{price}}, quota: {{quota}}", map[string]any{
			"plan":  planName,
			"price": float64(priceQuota) / common.QuotaPerUnit,
			"quota": priceQuota,
		}))
	}
	return order, nil
}

// CancelQueuedCloudInstance cancels one queued instance and refunds its order
// in one transaction. Anything past the queue can no longer be cancelled:
// capacity may already be committed to it.
func CancelQueuedCloudInstance(userId, orderId int) (*CloudResourceOrder, bool, error) {
	cancelable := false
	err := DB.Transaction(func(tx *gorm.DB) error {
		var order CloudResourceOrder
		if err := lockForUpdate(tx).Where("id = ?", orderId).First(&order).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrCloudOrderNotFound
			}
			return err
		}
		if order.UserId != userId {
			return ErrCloudOrderNotFound
		}
		if order.Status != constant.CloudOrderStatusApproved || order.Kind != constant.CloudOrderKindPurchase {
			return ErrCloudOrderNotCancelable
		}
		var instance CloudResourceInstance
		if err := lockForUpdate(tx).Where("id = ?", order.InstanceId).First(&instance).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrCloudOrderNotCancelable
			}
			return err
		}
		if instance.Status != constant.CloudInstanceStatusQueued {
			return ErrCloudOrderNotCancelable
		}
		now := cloudNow()
		if err := tx.Model(&CloudResourceInstance{}).
			Where("id = ? AND status = ?", instance.Id, constant.CloudInstanceStatusQueued).
			Updates(map[string]any{"status": constant.CloudInstanceStatusCanceled, "updated_at": now}).Error; err != nil {
			return err
		}
		credited, err := creditCloudRefundTx(tx, order.Id, order.UserId, order.PriceQuota,
			[]string{constant.CloudOrderStatusApproved}, constant.CloudOrderStatusRefunded, now)
		if err != nil {
			return err
		}
		cancelable = credited || order.PriceQuota == 0
		return nil
	})
	if err != nil {
		return nil, false, err
	}
	if !cancelable {
		return nil, false, nil
	}
	var order CloudResourceOrder
	if err := DB.Where("id = ?", orderId).First(&order).Error; err != nil {
		return nil, false, err
	}
	if order.PriceQuota > 0 {
		syncCreditUserQuotaCache(order.UserId, int(order.PriceQuota), "cloud order cancellation")
		RecordLog(order.UserId, LogTypeRefund, common.NewMessage("Cloud resource order cancelled, price: {{price}}, quota: {{quota}}", map[string]any{
			"price": float64(order.PriceQuota) / common.QuotaPerUnit,
			"quota": order.PriceQuota,
		}))
	}
	return &order, true, nil
}

// ReviewCloudOrder applies one review decision. Approval creates the queued
// instance; rejection of a paid order returns the money while the order keeps
// the rejected status, matching how the review queue reads.
func ReviewCloudOrder(orderId, reviewerId int, approved bool, note string) (*CloudResourceOrder, *CloudResourceInstance, bool, error) {
	var order *CloudResourceOrder
	var instance *CloudResourceInstance
	refunded := false
	err := DB.Transaction(func(tx *gorm.DB) error {
		var locked CloudResourceOrder
		if err := lockForUpdate(tx).Where("id = ?", orderId).First(&locked).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrCloudOrderNotFound
			}
			return err
		}
		if locked.Status != constant.CloudOrderStatusPendingReview {
			return ErrCloudOrderNotPending
		}
		now := cloudNow()
		if approved {
			result := tx.Model(&CloudResourceOrder{}).
				Where("id = ? AND status = ?", locked.Id, constant.CloudOrderStatusPendingReview).
				Updates(map[string]any{
					"status":      constant.CloudOrderStatusApproved,
					"reviewer_id": reviewerId,
					"review_note": note,
					"reviewed_at": now,
					"updated_at":  now,
				})
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected == 0 {
				return ErrCloudOrderNotPending
			}
			locked.Status = constant.CloudOrderStatusApproved
			created, err := newCloudInstanceTx(tx, &locked, locked.UserId, "", now)
			if err != nil {
				return err
			}
			instance = created
		} else {
			result := tx.Model(&CloudResourceOrder{}).
				Where("id = ? AND status = ?", locked.Id, constant.CloudOrderStatusPendingReview).
				Updates(map[string]any{
					"status":      constant.CloudOrderStatusRejected,
					"reviewer_id": reviewerId,
					"review_note": note,
					"reviewed_at": now,
					"updated_at":  now,
				})
			if result.Error != nil {
				return result.Error
			}
			if result.RowsAffected == 0 {
				return ErrCloudOrderNotPending
			}
			locked.Status = constant.CloudOrderStatusRejected
			if locked.PriceQuota > 0 {
				if err := tx.Model(&User{}).Where("id = ?", locked.UserId).
					Update("quota", gorm.Expr("quota + ?", locked.PriceQuota)).Error; err != nil {
					return err
				}
				if err := tx.Model(&CloudResourceOrder{}).Where("id = ?", locked.Id).
					Update("refunded_at", now).Error; err != nil {
					return err
				}
				locked.RefundedAt = now
				refunded = true
			}
		}
		locked.ReviewNote = note
		locked.ReviewerId = reviewerId
		locked.ReviewedAt = now
		order = &locked
		return nil
	})
	if err != nil {
		return nil, nil, false, err
	}
	if refunded {
		syncCreditUserQuotaCache(order.UserId, int(order.PriceQuota), "cloud order rejection")
		RecordLog(order.UserId, LogTypeRefund, common.NewMessage("Cloud resource order rejected and refunded, price: {{price}}, quota: {{quota}}", map[string]any{
			"price": float64(order.PriceQuota) / common.QuotaPerUnit,
			"quota": order.PriceQuota,
		}))
	}
	return order, instance, refunded, nil
}
