package controller

import (
	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/dto"
	"github.com/QuantumNous/new-api/model"
)

func cloudSpecView(spec model.CloudComputerSpec) dto.CloudComputerSpec {
	return dto.CloudComputerSpec{
		CPUCores: spec.CPUCores,
		MemoryGB: spec.MemoryGB,
		Disk:     spec.Disk,
		Image:    spec.Image,
	}
}

// cloudOrderSnapshot decodes the frozen plan content of an order. A corrupt
// snapshot yields nil so list endpoints keep rendering.
func cloudOrderSnapshot(order *model.CloudResourceOrder) *model.CloudResourcePlan {
	if order == nil {
		return nil
	}
	plan, err := order.GetPlanSnapshot()
	if err != nil {
		return nil
	}
	return plan
}

func buildCloudPlanView(plan *model.CloudResourcePlan) dto.CloudPlanView {
	view := dto.CloudPlanView{
		Id:              plan.Id,
		Name:            plan.Name,
		Description:     plan.Description,
		Cover:           plan.Cover,
		ResourceType:    plan.ResourceType,
		BillingType:     plan.BillingType,
		PriceQuota:      plan.PriceQuota,
		DurationSeconds: plan.DurationSeconds,
		ReviewRequired:  plan.ReviewRequired,
		RetentionDays:   plan.RetentionDays,
		Status:          plan.Status,
		SortOrder:       plan.SortOrder,
		CreatedAt:       plan.CreatedAt,
		UpdatedAt:       plan.UpdatedAt,
	}
	if spec, err := plan.GetSpec(); err == nil && spec != nil {
		view.Spec = cloudSpecView(*spec)
	}
	return view
}

func buildCloudOrderView(order *model.CloudResourceOrder, username string) dto.CloudOrderView {
	view := dto.CloudOrderView{
		Id:              order.Id,
		TradeNo:         order.TradeNo,
		UserId:          order.UserId,
		Username:        username,
		PlanId:          order.PlanId,
		InstanceId:      order.InstanceId,
		Kind:            order.Kind,
		PriceQuota:      order.PriceQuota,
		ClientRequestId: order.ClientRequestId,
		Status:          order.Status,
		ReviewerId:      order.ReviewerId,
		ReviewNote:      order.ReviewNote,
		ReviewedAt:      order.ReviewedAt,
		RefundedAt:      order.RefundedAt,
		CreatedAt:       order.CreatedAt,
		UpdatedAt:       order.UpdatedAt,
	}
	if snapshot := cloudOrderSnapshot(order); snapshot != nil {
		view.PlanName = snapshot.Name
		if spec, err := snapshot.GetSpec(); err == nil && spec != nil {
			view.Spec = cloudSpecView(*spec)
		}
	}
	return view
}

func buildCloudInstanceView(instance *model.CloudResourceInstance, username string, snapshot *model.CloudResourcePlan) dto.CloudInstanceView {
	view := dto.CloudInstanceView{
		Id:             instance.Id,
		UserId:         instance.UserId,
		Username:       username,
		OrderId:        instance.OrderId,
		PlanId:         instance.PlanId,
		NodeId:         instance.NodeId,
		Name:           instance.Name,
		IsFree:         instance.IsFree,
		Status:         instance.Status,
		FirstRunningAt: instance.FirstRunningAt,
		ExpiresAt:      instance.ExpiresAt,
		Reminded3dAt:   instance.Reminded3dAt,
		Reminded1dAt:   instance.Reminded1dAt,
		Attempts:       instance.Attempts,
		NextAttemptAt:  instance.NextAttemptAt,
		LastError:      instance.LastError,
		CreatedAt:      instance.CreatedAt,
		UpdatedAt:      instance.UpdatedAt,
	}
	if snapshot != nil {
		view.PlanName = snapshot.Name
		view.DurationSeconds = snapshot.DurationSeconds
		view.RetentionDays = snapshot.RetentionDays
		view.PriceQuota = snapshot.PriceQuota
		if spec, err := snapshot.GetSpec(); err == nil && spec != nil {
			view.Spec = cloudSpecView(*spec)
		}
	}
	return view
}

// buildCloudInstanceViewFor loads the purchase order snapshot of one instance.
func buildCloudInstanceViewFor(instance *model.CloudResourceInstance, username string) dto.CloudInstanceView {
	var snapshot *model.CloudResourcePlan
	if order, err := model.GetCloudResourceOrder(instance.OrderId); err == nil {
		snapshot = cloudOrderSnapshot(order)
	}
	return buildCloudInstanceView(instance, username, snapshot)
}

// buildCloudInstanceViews loads the purchase order snapshots of a batch of
// instances in one query.
func buildCloudInstanceViews(instances []model.CloudResourceInstance, usernames map[int]string) []dto.CloudInstanceView {
	orderIds := make([]int, 0, len(instances))
	for i := range instances {
		orderIds = append(orderIds, instances[i].OrderId)
	}
	snapshots := make(map[int]*model.CloudResourcePlan, len(orderIds))
	if orders, err := model.GetCloudOrdersByIds(orderIds); err == nil {
		for i := range orders {
			snapshots[orders[i].Id] = cloudOrderSnapshot(&orders[i])
		}
	}
	views := make([]dto.CloudInstanceView, 0, len(instances))
	for i := range instances {
		views = append(views, buildCloudInstanceView(&instances[i], usernames[instances[i].UserId], snapshots[instances[i].OrderId]))
	}
	return views
}

func loadCloudUsernames(userIds []int) map[int]string {
	unique := make([]int, 0, len(userIds))
	seen := make(map[int]struct{}, len(userIds))
	for _, id := range userIds {
		if _, ok := seen[id]; ok || id <= 0 {
			continue
		}
		seen[id] = struct{}{}
		unique = append(unique, id)
	}
	if len(unique) == 0 {
		return map[int]string{}
	}
	names, err := model.GetUsernamesByIds(unique)
	if err != nil {
		common.SysLog(common.LogText("failed to load usernames for cloud resources: %s", err.Error()))
		return map[int]string{}
	}
	return names
}

// buildCloudOrderViews converts orders, filling usernames when withUsername.
func buildCloudOrderViews(orders []model.CloudResourceOrder, withUsername bool) []dto.CloudOrderView {
	usernames := map[int]string{}
	if withUsername {
		userIds := make([]int, 0, len(orders))
		for i := range orders {
			userIds = append(userIds, orders[i].UserId)
		}
		usernames = loadCloudUsernames(userIds)
	}
	views := make([]dto.CloudOrderView, 0, len(orders))
	for i := range orders {
		views = append(views, buildCloudOrderView(&orders[i], usernames[orders[i].UserId]))
	}
	return views
}
