package model

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func setupCloudResourceTest(t *testing.T) {
	t.Helper()
	require.NoError(t, DB.AutoMigrate(&User{}, &CloudResourcePlan{}, &CloudResourceOrder{},
		&CloudResourceInstance{}, &CloudNode{}, &CloudResourceEvent{}, &DesktopAuthRequest{}))
	for _, table := range []string{"users", "cloud_resource_plans", "cloud_resource_orders",
		"cloud_resource_instances", "cloud_nodes", "cloud_resource_events", "desktop_auth_requests"} {
		require.NoError(t, DB.Exec("DELETE FROM "+table).Error)
	}
	previousMemoryCache := common.MemoryCacheEnabled
	common.MemoryCacheEnabled = false
	t.Cleanup(func() { common.MemoryCacheEnabled = previousMemoryCache })
}

func seedCloudBuyer(t *testing.T, quota int) *User {
	t.Helper()
	user := &User{
		Username: "cloud-" + common.GetRandomString(8),
		AffCode:  "cloud-" + common.GetRandomString(8),
		Quota:    quota,
		Status:   common.UserStatusEnabled,
		Group:    "default",
	}
	require.NoError(t, DB.Create(user).Error)
	return user
}

func seedCloudPlan(t *testing.T, name, billingType string, priceQuota, durationSeconds int64, reviewRequired bool) *CloudResourcePlan {
	t.Helper()
	spec, err := common.Marshal(CloudComputerSpec{CPUCores: 2, MemoryGB: 4, Disk: "20GB", Image: "codey-desktop:latest"})
	require.NoError(t, err)
	plan := &CloudResourcePlan{
		Name:            name,
		ResourceType:    constant.CloudResourceTypeCloudComputer,
		SpecJson:        string(spec),
		BillingType:     billingType,
		PriceQuota:      priceQuota,
		DurationSeconds: durationSeconds,
		ReviewRequired:  reviewRequired,
		RetentionDays:   7,
		Status:          constant.CloudPlanStatusListed,
	}
	require.NoError(t, DB.Create(plan).Error)
	return plan
}

func storedCloudQuota(t *testing.T, userId int) int {
	t.Helper()
	var user User
	require.NoError(t, DB.First(&user, userId).Error)
	return user.Quota
}

func countCloudRows(t *testing.T, value any) int64 {
	t.Helper()
	var count int64
	require.NoError(t, DB.Model(value).Count(&count).Error)
	return count
}

func TestCloudPurchaseChargesWalletOncePerClientRequest(t *testing.T) {
	setupCloudResourceTest(t)
	buyer := seedCloudBuyer(t, 100000)
	plan := seedCloudPlan(t, "Standard", constant.CloudPlanBillingPaid, 30000, 3600, false)

	order, instance, err := PurchaseCloudResource(buyer.Id, plan.Id, "my desktop", "req-1")
	require.NoError(t, err)
	require.NotNil(t, order)
	require.NotNil(t, instance)
	assert.Equal(t, constant.CloudOrderKindPurchase, order.Kind)
	assert.Equal(t, constant.CloudOrderStatusApproved, order.Status)
	assert.Equal(t, int64(30000), order.PriceQuota)
	assert.Equal(t, instance.Id, order.InstanceId)
	assert.Equal(t, constant.CloudInstanceStatusQueued, instance.Status)
	assert.Equal(t, "my desktop", instance.Name)
	assert.Equal(t, buyer.Id, instance.UserId)
	assert.Equal(t, plan.Id, instance.PlanId)
	assert.Equal(t, order.Id, instance.OrderId)
	assert.False(t, instance.IsFree)
	assert.Equal(t, 70000, storedCloudQuota(t, buyer.Id), "the wallet is charged the plan price")

	duplicate, duplicateInstance, err := PurchaseCloudResource(buyer.Id, plan.Id, "my desktop", "req-1")
	var duplicateErr *CloudDuplicateRequestError
	require.ErrorAs(t, err, &duplicateErr)
	require.NotNil(t, duplicate)
	assert.Equal(t, order.Id, duplicate.Id, "a retried request answers with the original order")
	assert.Nil(t, duplicateInstance)
	assert.Equal(t, 70000, storedCloudQuota(t, buyer.Id), "a retried request never charges twice")
	assert.EqualValues(t, 1, countCloudRows(t, &CloudResourceOrder{}))
	assert.EqualValues(t, 1, countCloudRows(t, &CloudResourceInstance{}))

	unnamed, unnamedInstance, err := PurchaseCloudResource(buyer.Id, plan.Id, "", "req-2")
	require.NoError(t, err)
	require.NotNil(t, unnamedInstance)
	assert.Equal(t, plan.Name, unnamedInstance.Name, "an empty name falls back to the plan name")
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id))
	assert.NotEqual(t, order.Id, unnamed.Id)
}

func TestCloudFreePlanLimitAndReview(t *testing.T) {
	setupCloudResourceTest(t)
	plan := seedCloudPlan(t, "Free desktop", constant.CloudPlanBillingFree, 0, 3600, false)

	buyer := seedCloudBuyer(t, 50000)
	order, instance, err := PurchaseCloudResource(buyer.Id, plan.Id, "free one", "free-1")
	require.NoError(t, err)
	require.NotNil(t, instance)
	assert.True(t, instance.IsFree)
	assert.Equal(t, constant.CloudOrderStatusApproved, order.Status)
	assert.Equal(t, 50000, storedCloudQuota(t, buyer.Id), "a free plan never charges the wallet")

	_, _, err = PurchaseCloudResource(buyer.Id, plan.Id, "free two", "free-2")
	require.ErrorIs(t, err, ErrCloudFreeLimitReached)
	assert.EqualValues(t, 1, countCloudRows(t, &CloudResourceOrder{}), "the refused purchase writes no order")

	canceled, canceledOK, err := CancelQueuedCloudInstance(buyer.Id, order.Id)
	require.NoError(t, err)
	require.True(t, canceledOK)
	assert.Equal(t, constant.CloudOrderStatusRefunded, canceled.Status)
	var canceledInstance CloudResourceInstance
	require.NoError(t, DB.First(&canceledInstance, instance.Id).Error)
	assert.Equal(t, constant.CloudInstanceStatusCanceled, canceledInstance.Status)

	_, again, err := PurchaseCloudResource(buyer.Id, plan.Id, "free again", "free-3")
	require.NoError(t, err)
	require.NotNil(t, again, "canceling releases the free computer slot")

	reviewed := seedCloudPlan(t, "Free reviewed", constant.CloudPlanBillingFree, 0, 3600, true)
	second := seedCloudBuyer(t, 0)
	pendingOrder, pendingInstance, err := PurchaseCloudResource(second.Id, reviewed.Id, "", "review-free-1")
	require.NoError(t, err)
	assert.Nil(t, pendingInstance)
	assert.Equal(t, constant.CloudOrderStatusPendingReview, pendingOrder.Status)

	_, _, err = PurchaseCloudResource(second.Id, reviewed.Id, "", "review-free-2")
	require.ErrorIs(t, err, ErrCloudFreeLimitReached, "a pending free order already holds the slot")

	approved, approvedInstance, refunded, err := ReviewCloudOrder(pendingOrder.Id, 7, true, "welcome")
	require.NoError(t, err)
	require.NotNil(t, approvedInstance)
	assert.False(t, refunded)
	assert.Equal(t, constant.CloudOrderStatusApproved, approved.Status)
	assert.Equal(t, 7, approved.ReviewerId)
	assert.Equal(t, "welcome", approved.ReviewNote)
	assert.NotZero(t, approved.ReviewedAt)
	assert.True(t, approvedInstance.IsFree)
	assert.Equal(t, constant.CloudInstanceStatusQueued, approvedInstance.Status)
}

func TestCloudPurchaseRejectsUnavailableAndUnaffordablePlans(t *testing.T) {
	cases := []struct {
		name    string
		prepare func(t *testing.T, buyer *User) *CloudResourcePlan
		planId  func(plan *CloudResourcePlan) int
		nameArg string
		wantErr error
	}{
		{
			name: "insufficient balance",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				return seedCloudPlan(t, "Expensive", constant.CloudPlanBillingPaid, 30000, 3600, false)
			},
			wantErr: ErrCloudInsufficientBalance,
		},
		{
			name: "delisted plan",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				plan := seedCloudPlan(t, "Delisted", constant.CloudPlanBillingPaid, 1000, 3600, false)
				require.NoError(t, DB.Model(plan).Update("status", constant.CloudPlanStatusDelisted).Error)
				return plan
			},
			wantErr: ErrCloudPlanUnavailable,
		},
		{
			name: "draft plan",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				plan := seedCloudPlan(t, "Draft", constant.CloudPlanBillingPaid, 1000, 3600, false)
				require.NoError(t, DB.Model(plan).Update("status", constant.CloudPlanStatusDraft).Error)
				return plan
			},
			wantErr: ErrCloudPlanUnavailable,
		},
		{
			name: "soft deleted plan",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				plan := seedCloudPlan(t, "Removed", constant.CloudPlanBillingPaid, 1000, 3600, false)
				require.NoError(t, DB.Model(plan).Update("deleted_at", common.GetTimestamp()).Error)
				return plan
			},
			wantErr: ErrCloudPlanUnavailable,
		},
		{
			name:    "missing plan",
			prepare: func(*testing.T, *User) *CloudResourcePlan { return nil },
			planId:  func(*CloudResourcePlan) int { return 999999 },
			wantErr: ErrCloudPlanNotFound,
		},
		{
			name: "paid plan without a price",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				return seedCloudPlan(t, "Broken", constant.CloudPlanBillingPaid, 0, 3600, false)
			},
			wantErr: ErrCloudPriceOutOfRange,
		},
		{
			name: "paid plan above wallet bound",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				return seedCloudPlan(t, "Overflow", constant.CloudPlanBillingPaid, common.MaxWalletQuota+1, 3600, false)
			},
			wantErr: ErrCloudPriceOutOfRange,
		},
		{
			name: "free plan with a price",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				return seedCloudPlan(t, "Free but priced", constant.CloudPlanBillingFree, 100, 3600, false)
			},
			wantErr: ErrCloudPriceOutOfRange,
		},
		{
			name: "name too long",
			prepare: func(t *testing.T, _ *User) *CloudResourcePlan {
				return seedCloudPlan(t, "Cheap", constant.CloudPlanBillingPaid, 1000, 3600, false)
			},
			nameArg: strings.Repeat("x", CloudMaxInstanceNameLen+1),
			wantErr: ErrCloudInstanceNameTooLong,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			setupCloudResourceTest(t)
			buyer := seedCloudBuyer(t, 1000)
			plan := tc.prepare(t, buyer)
			planId := 0
			if tc.planId != nil {
				planId = tc.planId(plan)
			} else {
				planId = plan.Id
			}
			name := tc.nameArg
			if name == "" {
				name = "desktop"
			}
			order, instance, err := PurchaseCloudResource(buyer.Id, planId, name, "reject-1")
			require.ErrorIs(t, err, tc.wantErr)
			assert.Nil(t, order)
			assert.Nil(t, instance)
			assert.Equal(t, 1000, storedCloudQuota(t, buyer.Id), "a rejected purchase leaves the wallet untouched")
			assert.Zero(t, countCloudRows(t, &CloudResourceOrder{}), "a rejected purchase writes no order")
			assert.Zero(t, countCloudRows(t, &CloudResourceInstance{}))
		})
	}
}

func TestCloudRefundCreditsExactlyOnce(t *testing.T) {
	setupCloudResourceTest(t)
	buyer := seedCloudBuyer(t, 50000)
	plan := seedCloudPlan(t, "Paid", constant.CloudPlanBillingPaid, 20000, 3600, false)
	order, _, err := PurchaseCloudResource(buyer.Id, plan.Id, "desktop", "refund-1")
	require.NoError(t, err)
	assert.Equal(t, 30000, storedCloudQuota(t, buyer.Id))

	result, refunded, err := RefundCloudOrder(order.Id, "manual")
	require.NoError(t, err)
	require.True(t, refunded)
	require.NotNil(t, result)
	assert.Equal(t, int64(20000), result.PriceQuota)
	assert.Equal(t, buyer.Id, result.UserId)
	assert.Equal(t, "Paid", result.PlanName)
	assert.Equal(t, 50000, storedCloudQuota(t, buyer.Id), "the refund returns the full price")

	_, refundedAgain, err := RefundCloudOrder(order.Id, "manual")
	require.NoError(t, err)
	assert.False(t, refundedAgain, "a second refund must not credit again")
	assert.Equal(t, 50000, storedCloudQuota(t, buyer.Id))
	var stored CloudResourceOrder
	require.NoError(t, DB.First(&stored, order.Id).Error)
	assert.Equal(t, constant.CloudOrderStatusRefunded, stored.Status)
	assert.NotZero(t, stored.RefundedAt)

	reviewed := seedCloudPlan(t, "Reviewed", constant.CloudPlanBillingPaid, 10000, 3600, true)
	pending, _, err := PurchaseCloudResource(buyer.Id, reviewed.Id, "", "refund-2")
	require.NoError(t, err)
	require.Equal(t, constant.CloudOrderStatusPendingReview, pending.Status)
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id))

	_, refundedPending, err := RefundCloudOrder(pending.Id, "cancelled before review")
	require.NoError(t, err)
	assert.True(t, refundedPending, "a pending order can be refunded")
	assert.Equal(t, 50000, storedCloudQuota(t, buyer.Id))
}

func TestCloudCancelQueuedInstanceRules(t *testing.T) {
	setupCloudResourceTest(t)
	buyer := seedCloudBuyer(t, 50000)
	other := seedCloudBuyer(t, 50000)
	plan := seedCloudPlan(t, "Paid", constant.CloudPlanBillingPaid, 10000, 3600, false)

	order, instance, err := PurchaseCloudResource(buyer.Id, plan.Id, "desktop", "cancel-1")
	require.NoError(t, err)
	require.NotNil(t, instance)
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id))

	_, _, err = CancelQueuedCloudInstance(other.Id, order.Id)
	require.ErrorIs(t, err, ErrCloudOrderNotFound, "another user cannot cancel the order")

	canceled, ok, err := CancelQueuedCloudInstance(buyer.Id, order.Id)
	require.NoError(t, err)
	require.True(t, ok)
	assert.Equal(t, constant.CloudOrderStatusRefunded, canceled.Status)
	assert.Equal(t, 50000, storedCloudQuota(t, buyer.Id))
	var storedInstance CloudResourceInstance
	require.NoError(t, DB.First(&storedInstance, instance.Id).Error)
	assert.Equal(t, constant.CloudInstanceStatusCanceled, storedInstance.Status)

	_, ok, err = CancelQueuedCloudInstance(buyer.Id, order.Id)
	require.ErrorIs(t, err, ErrCloudOrderNotCancelable)
	assert.False(t, ok)

	secondOrder, secondInstance, err := PurchaseCloudResource(buyer.Id, plan.Id, "desktop 2", "cancel-2")
	require.NoError(t, err)
	require.NotNil(t, secondInstance)
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", secondInstance.Id).
		Update("status", constant.CloudInstanceStatusProvisioning).Error)
	_, ok, err = CancelQueuedCloudInstance(buyer.Id, secondOrder.Id)
	require.ErrorIs(t, err, ErrCloudOrderNotCancelable, "a provisioning instance can no longer be cancelled")
	assert.False(t, ok)
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id), "the refused cancellation refunds nothing")
}

func TestCloudReviewOrderApprovesOrRejectsOnce(t *testing.T) {
	setupCloudResourceTest(t)
	buyer := seedCloudBuyer(t, 50000)
	plan := seedCloudPlan(t, "Reviewed", constant.CloudPlanBillingPaid, 10000, 3600, true)

	order, instance, err := PurchaseCloudResource(buyer.Id, plan.Id, "", "review-1")
	require.NoError(t, err)
	assert.Nil(t, instance)
	assert.Equal(t, constant.CloudOrderStatusPendingReview, order.Status)
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id))

	approved, created, refunded, err := ReviewCloudOrder(order.Id, 77, true, "looks good")
	require.NoError(t, err)
	require.NotNil(t, created)
	assert.False(t, refunded)
	assert.Equal(t, constant.CloudOrderStatusApproved, approved.Status)
	assert.Equal(t, 77, approved.ReviewerId)
	assert.Equal(t, "looks good", approved.ReviewNote)
	assert.NotZero(t, approved.ReviewedAt)
	assert.Equal(t, constant.CloudInstanceStatusQueued, created.Status)
	assert.Equal(t, plan.Name, created.Name)
	assert.Equal(t, approved.InstanceId, created.Id)
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id), "approval keeps the paid amount")

	_, second, _, err := ReviewCloudOrder(order.Id, 77, true, "again")
	require.ErrorIs(t, err, ErrCloudOrderNotPending)
	assert.Nil(t, second)
	assert.EqualValues(t, 1, countCloudRows(t, &CloudResourceInstance{}), "a duplicate approval never mints a second instance")

	rejectOrder, _, err := PurchaseCloudResource(buyer.Id, plan.Id, "", "review-2")
	require.NoError(t, err)
	assert.Equal(t, 30000, storedCloudQuota(t, buyer.Id))
	rejected, rejectedInstance, rejectedRefund, err := ReviewCloudOrder(rejectOrder.Id, 77, false, "out of stock")
	require.NoError(t, err)
	assert.Nil(t, rejectedInstance)
	assert.True(t, rejectedRefund)
	assert.Equal(t, constant.CloudOrderStatusRejected, rejected.Status)
	assert.Equal(t, "out of stock", rejected.ReviewNote)
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id), "rejection returns the money")

	_, secondReject, _, err := ReviewCloudOrder(rejectOrder.Id, 77, false, "again")
	require.ErrorIs(t, err, ErrCloudOrderNotPending)
	assert.Nil(t, secondReject)
	_, refundedAfterReject, err := RefundCloudOrder(rejectOrder.Id, "late refund")
	require.NoError(t, err)
	assert.False(t, refundedAfterReject, "a rejected order was already refunded")
	assert.Equal(t, 40000, storedCloudQuota(t, buyer.Id))

	_, _, _, err = ReviewCloudOrder(999999, 77, true, "")
	require.ErrorIs(t, err, ErrCloudOrderNotFound)
}

func TestCloudRenewalUsesSnapshotAndExtendsDeadline(t *testing.T) {
	setupCloudResourceTest(t)
	buyer := seedCloudBuyer(t, 100000)
	plan := seedCloudPlan(t, "Monthly", constant.CloudPlanBillingPaid, 10000, 3600, false)
	_, instance, err := PurchaseCloudResource(buyer.Id, plan.Id, "desktop", "renew-buy")
	require.NoError(t, err)
	require.NotNil(t, instance)
	assert.Equal(t, 90000, storedCloudQuota(t, buyer.Id))

	// Editing the plan after the sale must not change what renewal charges or grants.
	require.NoError(t, DB.Model(plan).Updates(map[string]any{"name": "Changed", "price_quota": 99999, "duration_seconds": 100}).Error)

	now := cloudNow()
	futureDeadline := now + 5000
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", instance.Id).Updates(map[string]any{
		"status":         constant.CloudInstanceStatusRunning,
		"expires_at":     futureDeadline,
		"reminded_3d_at": 11,
		"reminded_1d_at": 22,
	}).Error)

	renewal, err := RenewCloudInstance(buyer.Id, instance.Id, "renew-1")
	require.NoError(t, err)
	require.NotNil(t, renewal)
	assert.Equal(t, constant.CloudOrderKindRenewal, renewal.Kind)
	assert.Equal(t, constant.CloudOrderStatusApproved, renewal.Status)
	assert.Equal(t, instance.Id, renewal.InstanceId)
	assert.Equal(t, int64(10000), renewal.PriceQuota, "renewal charges the frozen snapshot price")
	assert.Equal(t, 80000, storedCloudQuota(t, buyer.Id))
	var renewed CloudResourceInstance
	require.NoError(t, DB.First(&renewed, instance.Id).Error)
	assert.Equal(t, futureDeadline+3600, renewed.ExpiresAt, "renewal extends the current deadline by the snapshot duration")
	assert.Zero(t, renewed.Reminded3dAt, "renewal resets the reminder markers")
	assert.Zero(t, renewed.Reminded1dAt)
	assert.Equal(t, constant.CloudInstanceStatusRunning, renewed.Status)

	duplicate, err := RenewCloudInstance(buyer.Id, instance.Id, "renew-1")
	var duplicateErr *CloudDuplicateRequestError
	require.ErrorAs(t, err, &duplicateErr)
	require.NotNil(t, duplicate)
	assert.Equal(t, renewal.Id, duplicate.Id)
	assert.Equal(t, 80000, storedCloudQuota(t, buyer.Id))
	require.NoError(t, DB.First(&renewed, instance.Id).Error)
	assert.Equal(t, futureDeadline+3600, renewed.ExpiresAt)

	// A retention-period renewal restarts from now and wakes the instance as stopped.
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", instance.Id).Updates(map[string]any{
		"status":         constant.CloudInstanceStatusExpired,
		"expires_at":     now - 5000,
		"reminded_3d_at": 33,
		"reminded_1d_at": 44,
	}).Error)
	before := cloudNow()
	_, err = RenewCloudInstance(buyer.Id, instance.Id, "renew-2")
	require.NoError(t, err)
	after := cloudNow()
	require.NoError(t, DB.First(&renewed, instance.Id).Error)
	assert.GreaterOrEqual(t, renewed.ExpiresAt, before+3600)
	assert.LessOrEqual(t, renewed.ExpiresAt, after+3600)
	assert.Equal(t, constant.CloudInstanceStatusStopped, renewed.Status)
	assert.Zero(t, renewed.Reminded3dAt)
	assert.Zero(t, renewed.Reminded1dAt)
	assert.Equal(t, 70000, storedCloudQuota(t, buyer.Id))

	// Past the retention window the expiry worker owns the instance: renewal
	// must be refused instead of reviving a computer due for deletion.
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", instance.Id).Updates(map[string]any{
		"status":     constant.CloudInstanceStatusExpired,
		"expires_at": now - 8*86400,
	}).Error)
	_, err = RenewCloudInstance(buyer.Id, instance.Id, "renew-late")
	require.ErrorIs(t, err, ErrCloudInstanceInvalidState)
	assert.Equal(t, 70000, storedCloudQuota(t, buyer.Id), "a refused renewal charges nothing")

	// Renewal rules: owner only, no free plans, no transitional states, no overdraft.
	other := seedCloudBuyer(t, 100000)
	_, err = RenewCloudInstance(other.Id, instance.Id, "renew-other")
	require.ErrorIs(t, err, ErrCloudInstanceNotFound)

	freePlan := seedCloudPlan(t, "Free", constant.CloudPlanBillingFree, 0, 3600, false)
	_, freeInstance, err := PurchaseCloudResource(buyer.Id, freePlan.Id, "", "renew-free-buy")
	require.NoError(t, err)
	require.NotNil(t, freeInstance)
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", freeInstance.Id).Update("status", constant.CloudInstanceStatusRunning).Error)
	_, err = RenewCloudInstance(buyer.Id, freeInstance.Id, "renew-free")
	require.ErrorIs(t, err, ErrCloudPlanNotRenewable)

	lifetimePlan := seedCloudPlan(t, "Lifetime", constant.CloudPlanBillingPaid, 1000, 0, false)
	_, lifetimeInstance, err := PurchaseCloudResource(buyer.Id, lifetimePlan.Id, "", "renew-lifetime-buy")
	require.NoError(t, err)
	require.NotNil(t, lifetimeInstance)
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", lifetimeInstance.Id).Update("status", constant.CloudInstanceStatusRunning).Error)
	_, err = RenewCloudInstance(buyer.Id, lifetimeInstance.Id, "renew-lifetime")
	require.ErrorIs(t, err, ErrCloudPlanNotRenewable)

	queuedPlan := seedCloudPlan(t, "Queued", constant.CloudPlanBillingPaid, 1000, 3600, false)
	_, queuedInstance, err := PurchaseCloudResource(buyer.Id, queuedPlan.Id, "", "renew-queued-buy")
	require.NoError(t, err)
	require.NotNil(t, queuedInstance)
	_, err = RenewCloudInstance(buyer.Id, queuedInstance.Id, "renew-queued")
	require.ErrorIs(t, err, ErrCloudInstanceInvalidState)

	require.NoError(t, DB.Model(&User{}).Where("id = ?", other.Id).Update("quota", 0).Error)
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", instance.Id).Update("status", constant.CloudInstanceStatusRunning).Error)
	require.NoError(t, DB.Model(&CloudResourceInstance{}).Where("id = ?", instance.Id).Update("user_id", other.Id).Error)
	_, err = RenewCloudInstance(other.Id, instance.Id, "renew-poor")
	require.ErrorIs(t, err, ErrCloudInsufficientBalance)
}

func TestCloudWorkerQueriesCountUnfinishedInstances(t *testing.T) {
	setupCloudResourceTest(t)
	buyer := seedCloudBuyer(t, 0)
	node := &CloudNode{Name: "node-a", ApiUrl: "http://node.invalid", Capacity: 10, Status: constant.CloudNodeStatusEnabled}
	require.NoError(t, DB.Create(node).Error)
	otherNode := &CloudNode{Name: "node-b", ApiUrl: "http://node-b.invalid", Capacity: 10, Status: constant.CloudNodeStatusEnabled}
	require.NoError(t, DB.Create(otherNode).Error)

	now := cloudNow()
	unfinished := []string{
		constant.CloudInstanceStatusQueued, constant.CloudInstanceStatusProvisioning,
		constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped,
		constant.CloudInstanceStatusExpired, constant.CloudInstanceStatusDeleting,
	}
	nextOrderId := 1
	insert := func(nodeId int, status string, expiresAt int64) *CloudResourceInstance {
		instance := &CloudResourceInstance{
			UserId: buyer.Id, OrderId: nextOrderId, PlanId: 1, NodeId: nodeId, Name: status,
			Status: status, ExpiresAt: expiresAt, CreatedAt: now, UpdatedAt: now,
		}
		nextOrderId++
		require.NoError(t, DB.Create(instance).Error)
		return instance
	}
	for _, status := range unfinished {
		insert(node.Id, status, 0)
	}
	for _, status := range []string{constant.CloudInstanceStatusFailed, constant.CloudInstanceStatusCanceled, constant.CloudInstanceStatusDeleted} {
		insert(node.Id, status, 0)
	}
	insert(otherNode.Id, constant.CloudInstanceStatusRunning, 0)

	usage, err := CountCloudNodeUsage(node.Id)
	require.NoError(t, err)
	assert.Equal(t, int64(len(unfinished)), usage, "every unfinished instance reserves a slot")

	// Provisioning candidates: a queued instance whose retry time arrived, and a
	// provisioning instance stuck past the threshold.
	queued := insert(node.Id, constant.CloudInstanceStatusQueued, 0)
	require.NoError(t, DB.Model(queued).Update("next_attempt_at", now-1).Error)
	future := insert(node.Id, constant.CloudInstanceStatusQueued, 0)
	require.NoError(t, DB.Model(future).Update("next_attempt_at", now+3600).Error)
	stuck := insert(node.Id, constant.CloudInstanceStatusProvisioning, 0)
	require.NoError(t, DB.Model(stuck).Update("updated_at", now-601).Error)
	fresh := insert(node.Id, constant.CloudInstanceStatusProvisioning, 0)

	candidates, err := ListCloudProvisioningCandidates(now, now-600, 50)
	require.NoError(t, err)
	ids := make([]int, 0, len(candidates))
	for i := range candidates {
		ids = append(ids, candidates[i].Id)
	}
	assert.Contains(t, ids, queued.Id)
	assert.Contains(t, ids, stuck.Id)
	assert.NotContains(t, ids, future.Id)
	assert.NotContains(t, ids, fresh.Id)
	assert.True(t, HasCloudProvisioningWork(now, now-600))

	// Overdue, reminder and retention queries only look at live states.
	running := insert(node.Id, constant.CloudInstanceStatusRunning, now-10)
	soon := insert(node.Id, constant.CloudInstanceStatusStopped, now+2*24*3600)
	farAway := insert(node.Id, constant.CloudInstanceStatusRunning, now+10*24*3600)
	overdue, err := ListOverdueCloudInstances(now, 50)
	require.NoError(t, err)
	overdueIds := make([]int, 0, len(overdue))
	for i := range overdue {
		overdueIds = append(overdueIds, overdue[i].Id)
	}
	assert.Contains(t, overdueIds, running.Id)
	assert.NotContains(t, overdueIds, soon.Id)

	reminders, err := ListCloudReminderCandidates(now, 50)
	require.NoError(t, err)
	reminderIds := make([]int, 0, len(reminders))
	for i := range reminders {
		reminderIds = append(reminderIds, reminders[i].Id)
	}
	assert.Contains(t, reminderIds, soon.Id)
	assert.NotContains(t, reminderIds, farAway.Id)
	assert.NotContains(t, reminderIds, running.Id)
}

func TestDesktopAuthRequestLifecycle(t *testing.T) {
	setupCloudResourceTest(t)
	const now int64 = 1_800_000_000

	t.Run("approve_claim_once", func(t *testing.T) {
		request, displayCode, pollToken, err := CreateDesktopAuthRequest("install-1", "MacBook", "203.0.113.9", now)
		require.NoError(t, err)
		assert.Len(t, request.UserCode, constant.DesktopAuthUserCodeLength)
		assert.Equal(t, FormatDesktopUserCode(request.UserCode), displayCode)
		assert.Len(t, pollToken, 64)
		assert.Equal(t, HashDesktopPollToken(pollToken), request.PollTokenHash)
		assert.NotEqual(t, pollToken, request.PollTokenHash, "only the poll token hash is stored")
		assert.Equal(t, int64(constant.DesktopAuthRequestTTLSeconds), request.ExpiresAt-now)

		found, err := FindDesktopAuthByPollToken(pollToken)
		require.NoError(t, err)
		assert.Equal(t, request.Id, found.Id)
		latest, err := FindLatestDesktopAuthByUserCode(strings.ToLower(displayCode))
		require.NoError(t, err)
		assert.Equal(t, request.Id, latest.Id)

		approved, err := ApproveDesktopAuth(displayCode, 42, 7, "198.51.100.1", "CodeY/1.0", now+10)
		require.NoError(t, err)
		assert.Equal(t, constant.DesktopAuthStatusApproved, approved.Status)
		assert.Equal(t, 42, approved.UserId)
		assert.Equal(t, int64(7), approved.ApprovedAuthVersion)
		assert.Equal(t, now+10, approved.ApprovedAt)

		_, err = ApproveDesktopAuth(displayCode, 42, 7, "198.51.100.1", "CodeY/1.0", now+11)
		require.ErrorIs(t, err, ErrDesktopAuthNotPending)

		claimed, err := ClaimDesktopAuthRequest(pollToken, now+20)
		require.NoError(t, err)
		require.NotNil(t, claimed)
		assert.Equal(t, constant.DesktopAuthStatusConsumed, claimed.Status)
		assert.Equal(t, now+20, claimed.ConsumedAt)
		assert.Equal(t, 42, claimed.UserId)
		assert.Equal(t, int64(7), claimed.ApprovedAuthVersion)

		replay, err := ClaimDesktopAuthRequest(pollToken, now+21)
		require.NoError(t, err)
		assert.Nil(t, replay, "an approved request is claimed exactly once")
		assert.Equal(t, constant.DesktopAuthStatusConsumed, EffectiveDesktopAuthStatus(claimed, now+30))
	})

	t.Run("expiry", func(t *testing.T) {
		_, code, pollToken, err := CreateDesktopAuthRequest("install-2", "Expired Book", "203.0.113.10", now)
		require.NoError(t, err)
		_, err = ApproveDesktopAuth(code, 42, 1, "198.51.100.1", "agent", now+constant.DesktopAuthRequestTTLSeconds+1)
		require.ErrorIs(t, err, ErrDesktopAuthInvalid)
		stored, err := FindDesktopAuthByPollToken(pollToken)
		require.NoError(t, err)
		assert.Equal(t, constant.DesktopAuthStatusExpired, stored.Status, "an expired approval is settled as expired")

		_, code2, pollToken2, err := CreateDesktopAuthRequest("install-3", "Late Claim", "203.0.113.11", now)
		require.NoError(t, err)
		_, err = ApproveDesktopAuth(code2, 42, 1, "198.51.100.1", "agent", now+100)
		require.NoError(t, err)
		late, err := ClaimDesktopAuthRequest(pollToken2, now+constant.DesktopAuthRequestTTLSeconds+1)
		require.NoError(t, err)
		assert.Nil(t, late, "an approval cannot be claimed after its window closes")

		ExpireDesktopAuthRequests(now + constant.DesktopAuthRequestTTLSeconds + 2)
		stored, err = FindDesktopAuthByPollToken(pollToken2)
		require.NoError(t, err)
		assert.Equal(t, constant.DesktopAuthStatusExpired, stored.Status)
		assert.Equal(t, constant.DesktopAuthStatusExpired, EffectiveDesktopAuthStatus(stored, now+constant.DesktopAuthRequestTTLSeconds+2))

		_, err = ApproveDesktopAuth("ZZZZZZZZ", 42, 1, "198.51.100.1", "agent", now)
		require.ErrorIs(t, err, ErrDesktopAuthInvalid)
		_, err = ClaimDesktopAuthRequest("unknown-token", now)
		require.ErrorIs(t, err, ErrDesktopAuthInvalid)
		_, err = FindLatestDesktopAuthByUserCode("ZZZZZZZZ")
		require.ErrorIs(t, err, ErrDesktopAuthInvalid)
	})

	t.Run("deny", func(t *testing.T) {
		_, code, pollToken, err := CreateDesktopAuthRequest("install-4", "Denied Book", "203.0.113.12", now)
		require.NoError(t, err)
		require.NoError(t, DenyDesktopAuth(code, 42, now+5))
		stored, err := FindDesktopAuthByPollToken(pollToken)
		require.NoError(t, err)
		assert.Equal(t, constant.DesktopAuthStatusDenied, stored.Status)
		assert.Equal(t, constant.DesktopAuthStatusDenied, EffectiveDesktopAuthStatus(stored, now+6))

		_, err = ApproveDesktopAuth(code, 42, 1, "198.51.100.1", "agent", now+7)
		require.ErrorIs(t, err, ErrDesktopAuthNotPending)
		claimed, err := ClaimDesktopAuthRequest(pollToken, now+8)
		require.NoError(t, err)
		assert.Nil(t, claimed)
	})

	t.Run("expired_rows_are_pruned_on_start", func(t *testing.T) {
		_, _, oldToken, err := CreateDesktopAuthRequest("install-5", "Old", "203.0.113.13", now)
		require.NoError(t, err)
		later := now + int64(constant.DesktopAuthRequestTTLSeconds) + 24*3600 + 10
		_, _, _, err = CreateDesktopAuthRequest("install-6", "New", "203.0.113.14", later)
		require.NoError(t, err)
		_, err = FindDesktopAuthByPollToken(oldToken)
		require.ErrorIs(t, err, ErrDesktopAuthInvalid, "long expired requests are deleted when a new one starts")
	})
}

func TestDesktopAuthCodeFormatting(t *testing.T) {
	assert.Equal(t, "ABCD-EFGH", FormatDesktopUserCode("ABCDEFGH"))
	assert.Equal(t, "ABCD", FormatDesktopUserCode("ABCD"))
	assert.Equal(t, "ABCDEFGH", NormalizeDesktopUserCode(" abcd-efgh "))
}

// TestCloudResourceMigrationsAreStable runs the cloud resource schema through
// AutoMigrate twice. The second pass must be a no-op, which is what makes a
// fresh install and an upgrade converge on the same schema.
func TestCloudResourceMigrationsAreStable(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			var dsn string
			switch dialect {
			case "sqlite":
				dsn = "local"
				previousPath := common.SQLitePath
				common.SQLitePath = filepath.Join(t.TempDir(), "cloud.db")
				t.Cleanup(func() { common.SQLitePath = previousPath })
			case "mysql":
				dsn = os.Getenv("TEST_MYSQL_DSN")
			case "postgres":
				dsn = os.Getenv("TEST_POSTGRES_DSN")
			}
			if dsn == "" {
				t.Skip("test database DSN is not configured")
			}
			t.Setenv("MIGRATION_TEST_DSN", dsn)
			db, _, err := chooseDB("MIGRATION_TEST_DSN", false)
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			t.Cleanup(func() { _ = sqlDB.Close() })

			models := []any{&User{}, &CloudResourcePlan{}, &CloudResourceOrder{}, &CloudResourceInstance{},
				&CloudNode{}, &CloudResourceEvent{}, &DesktopAuthRequest{}}
			require.NoError(t, db.AutoMigrate(models...))

			recorder := &migrationSQLRecorder{}
			second := db.Session(&gorm.Session{Logger: recorder})
			require.NoError(t, second.AutoMigrate(models...))
			assert.Empty(t, recorder.schemaMutations(), "the second migration must not change the schema")

			assert.True(t, db.Migrator().HasIndex(&CloudResourceOrder{}, "uk_cloud_order_client_request"))
			assert.True(t, db.Migrator().HasIndex(&CloudResourceInstance{}, "idx_cloud_instance_user_status"))
			assert.True(t, db.Migrator().HasIndex(&CloudResourceInstance{}, "idx_cloud_instance_status_retry"))
			assert.True(t, db.Migrator().HasIndex(&DesktopAuthRequest{}, "idx_desktop_auth_requests_poll_token_hash"))
			for _, column := range []string{"poll_token_hash", "approved_auth_version", "request_ip"} {
				assert.True(t, db.Migrator().HasColumn(&DesktopAuthRequest{}, column), column)
			}
		})
	}
}

// TestCloudResourceDatabaseMatrix exercises the order transactions, row locks
// and desktop authorization flow on every supported database.
func TestCloudResourceDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			var driver gorm.Dialector
			switch dialect {
			case "sqlite":
				driver = sqlite.Open(":memory:")
			case "mysql":
				dsn := os.Getenv("TEST_MYSQL_DSN")
				if dsn == "" {
					t.Skip("TEST_MYSQL_DSN is not configured")
				}
				driver = mysql.Open(dsn)
			case "postgres":
				dsn := os.Getenv("TEST_POSTGRES_DSN")
				if dsn == "" {
					t.Skip("TEST_POSTGRES_DSN is not configured")
				}
				driver = postgres.Open(dsn)
			}
			db, err := gorm.Open(driver, &gorm.Config{})
			require.NoError(t, err)
			sqlDB, err := db.DB()
			require.NoError(t, err)
			sqlDB.SetMaxOpenConns(1)
			previousDB, previousType, previousMemoryCache := DB, common.MainDatabaseType(), common.MemoryCacheEnabled
			DB = db
			common.SetMainDatabaseType(common.DatabaseType(dialect))
			common.MemoryCacheEnabled = false
			initCol()
			t.Cleanup(func() {
				DB = previousDB
				common.SetMainDatabaseType(previousType)
				common.MemoryCacheEnabled = previousMemoryCache
				initCol()
				assert.NoError(t, sqlDB.Close())
			})
			models := []any{&User{}, &CloudResourcePlan{}, &CloudResourceOrder{}, &CloudResourceInstance{},
				&CloudNode{}, &CloudResourceEvent{}, &DesktopAuthRequest{}}
			require.NoError(t, db.AutoMigrate(models...))
			require.NoError(t, db.AutoMigrate(models...), "migrations must be idempotent")
			var version string
			versionQuery := "SELECT version()"
			if dialect == "sqlite" {
				versionQuery = "SELECT sqlite_version()"
			}
			require.NoError(t, db.Raw(versionQuery).Scan(&version).Error)
			t.Logf("database version: %s", version)

			suffix := common.GetRandomString(10)
			buyer := &User{Username: "mx-" + suffix, AffCode: "mx-" + suffix, Quota: 100000, Status: common.UserStatusEnabled, Group: "default"}
			require.NoError(t, DB.Create(buyer).Error)
			t.Cleanup(func() { assert.NoError(t, db.Unscoped().Delete(&User{}, buyer.Id).Error) })

			spec, err := common.Marshal(CloudComputerSpec{CPUCores: 2, MemoryGB: 4, Disk: "20GB", Image: "codey-desktop:latest"})
			require.NoError(t, err)
			plan := &CloudResourcePlan{
				Name: "Matrix " + suffix, ResourceType: constant.CloudResourceTypeCloudComputer, SpecJson: string(spec),
				BillingType: constant.CloudPlanBillingPaid, PriceQuota: 30000, DurationSeconds: 3600,
				RetentionDays: 7, Status: constant.CloudPlanStatusListed,
			}
			require.NoError(t, DB.Create(plan).Error)
			t.Cleanup(func() { assert.NoError(t, db.Delete(&CloudResourcePlan{}, plan.Id).Error) })

			order, instance, err := PurchaseCloudResource(buyer.Id, plan.Id, "matrix desktop", "matrix-"+suffix)
			require.NoError(t, err)
			require.NotNil(t, instance)
			t.Cleanup(func() {
				assert.NoError(t, db.Where("order_id = ?", order.Id).Delete(&CloudResourceInstance{}).Error)
				assert.NoError(t, db.Delete(&CloudResourceOrder{}, order.Id).Error)
			})
			assert.Equal(t, 70000, storedCloudQuota(t, buyer.Id))
			assert.Equal(t, constant.CloudInstanceStatusQueued, instance.Status)

			duplicate, _, err := PurchaseCloudResource(buyer.Id, plan.Id, "matrix desktop", "matrix-"+suffix)
			var duplicateErr *CloudDuplicateRequestError
			require.ErrorAs(t, err, &duplicateErr)
			require.NotNil(t, duplicate)
			assert.Equal(t, order.Id, duplicate.Id)
			assert.Equal(t, 70000, storedCloudQuota(t, buyer.Id), "the client request id stays unique on every database")

			now := cloudNow()
			candidates, err := ListCloudProvisioningCandidates(now, now-600, 50)
			require.NoError(t, err)
			candidateIds := make([]int, 0, len(candidates))
			for i := range candidates {
				candidateIds = append(candidateIds, candidates[i].Id)
			}
			assert.Contains(t, candidateIds, instance.Id)
			assert.True(t, HasCloudProvisioningWork(now, now-600))

			transitioned, err := TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusQueued, constant.CloudInstanceStatusProvisioning, map[string]any{})
			require.NoError(t, err)
			require.True(t, transitioned)
			_, canceled, err := CancelQueuedCloudInstance(buyer.Id, order.Id)
			require.ErrorIs(t, err, ErrCloudOrderNotCancelable)
			assert.False(t, canceled)

			refund, refunded, err := RefundCloudOrder(order.Id, "matrix refund")
			require.NoError(t, err)
			require.True(t, refunded)
			assert.Equal(t, int64(30000), refund.PriceQuota)
			assert.Equal(t, 100000, storedCloudQuota(t, buyer.Id))
			_, refundedAgain, err := RefundCloudOrder(order.Id, "matrix refund")
			require.NoError(t, err)
			assert.False(t, refundedAgain)
			assert.Equal(t, 100000, storedCloudQuota(t, buyer.Id))

			reviewPlan := &CloudResourcePlan{
				Name: "Matrix review " + suffix, ResourceType: constant.CloudResourceTypeCloudComputer, SpecJson: string(spec),
				BillingType: constant.CloudPlanBillingPaid, PriceQuota: 10000, DurationSeconds: 3600,
				ReviewRequired: true, RetentionDays: 7, Status: constant.CloudPlanStatusListed,
			}
			require.NoError(t, DB.Create(reviewPlan).Error)
			t.Cleanup(func() { assert.NoError(t, db.Delete(&CloudResourcePlan{}, reviewPlan.Id).Error) })
			reviewOrder, _, err := PurchaseCloudResource(buyer.Id, reviewPlan.Id, "", "matrix-review-"+suffix)
			require.NoError(t, err)
			t.Cleanup(func() { assert.NoError(t, db.Delete(&CloudResourceOrder{}, reviewOrder.Id).Error) })
			assert.Equal(t, constant.CloudOrderStatusPendingReview, reviewOrder.Status)
			rejected, _, rejectedRefund, err := ReviewCloudOrder(reviewOrder.Id, 1, false, "matrix reject")
			require.NoError(t, err)
			assert.True(t, rejectedRefund)
			assert.Equal(t, constant.CloudOrderStatusRejected, rejected.Status)
			assert.Equal(t, 100000, storedCloudQuota(t, buyer.Id))

			request, code, pollToken, err := CreateDesktopAuthRequest("matrix-install", "Matrix Book", "203.0.113.5", now)
			require.NoError(t, err)
			t.Cleanup(func() { assert.NoError(t, db.Where("id = ?", request.Id).Delete(&DesktopAuthRequest{}).Error) })
			_, err = ApproveDesktopAuth(code, buyer.Id, 3, "198.51.100.7", "matrix-agent", now+5)
			require.NoError(t, err)
			claimed, err := ClaimDesktopAuthRequest(pollToken, now+10)
			require.NoError(t, err)
			require.NotNil(t, claimed)
			assert.Equal(t, constant.DesktopAuthStatusConsumed, claimed.Status)
			replay, err := ClaimDesktopAuthRequest(pollToken, now+11)
			require.NoError(t, err)
			assert.Nil(t, replay, "a claimed desktop authorization cannot be replayed")
		})
	}
}
