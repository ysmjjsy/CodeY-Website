package cloudresource

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
)

// ResourceHandler is the driver for one cloud resource type (design §6.1).
// The lifecycle workers resolve the handler from the resource type frozen in
// the plan snapshot instead of branching on the type themselves, so a second
// resource type only needs a new implementation registered below.
type ResourceHandler interface {
	// Provision creates the resource for an instance that has a node assigned
	// and makes it ready to run. It must be idempotent: a retried call after a
	// partial failure converges on the same resource.
	Provision(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance, plan *model.CloudResourcePlan) error
	Start(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error
	Stop(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error
	Restart(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error
	// Reset rebuilds the resource from its pinned image while keeping data.
	Reset(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error
	// Delete removes the resource together with its data.
	Delete(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error
	// Inspect reports the actual state of the resource on its node.
	Inspect(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) (*ComputerState, error)
}

var resourceHandlers = map[string]ResourceHandler{
	constant.CloudResourceTypeCloudComputer: cloudComputerHandler{},
}

// ResourceHandlerFor returns the handler registered for a resource type.
func ResourceHandlerFor(resourceType string) (ResourceHandler, bool) {
	handler, ok := resourceHandlers[resourceType]
	return handler, ok
}

// handlerForInstance resolves the handler for an instance from the purchase
// order's frozen plan snapshot and returns that snapshot. A snapshot that
// cannot be loaded falls back to the cloud computer handler so power and
// delete operations on an existing container are never blocked by missing
// order data; only an unsupported resource type is an error.
func handlerForInstance(instance *model.CloudResourceInstance) (ResourceHandler, *model.CloudResourcePlan, error) {
	plan, err := instancePurchasePlan(instance)
	if err != nil || plan == nil {
		logCloud(common.LogText("failed to load plan snapshot for cloud instance %d", instance.Id), err)
		return cloudComputerHandler{}, nil, nil
	}
	handler, ok := ResourceHandlerFor(plan.ResourceType)
	if !ok {
		return nil, plan, fmt.Errorf("unsupported cloud resource type %q", plan.ResourceType)
	}
	return handler, plan, nil
}

// AvailableComputerImages returns the intersection, not the union: assignNode
// chooses by capacity, so even a currently full node must support the plan.
func AvailableComputerImages(ctx context.Context) ([]string, error) {
	nodes, err := model.ListEnabledCloudNodes()
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	var shared []string
	for _, node := range nodes {
		if node.Capacity <= 0 {
			continue
		}
		if !activeConfig.Configured() {
			return nil, errors.New("cloud node agent is not configured")
		}
		images, err := NewNodeClient(node.ApiUrl, activeConfig.NodeSecret).ComputerImages(ctx)
		if err != nil {
			return nil, fmt.Errorf("cloud node %d image inventory: %w", node.Id, err)
		}
		if shared == nil {
			shared = images
			continue
		}
		shared = slices.DeleteFunc(shared, func(image string) bool {
			return !slices.Contains(images, image)
		})
	}
	if shared == nil {
		return []string{}, nil
	}
	return shared, nil
}

// cloudComputerHandler drives CodeGuys cloud computers: one Webtop container
// per instance on its node agent.
type cloudComputerHandler struct{}

func (cloudComputerHandler) Provision(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance, plan *model.CloudResourcePlan) error {
	spec, err := plan.GetSpec()
	if err != nil {
		return fmt.Errorf("invalid plan spec: %w", err)
	}
	memoryBytes := int64(spec.MemoryGB * float64(1<<30))
	if err := client.CreateComputer(ctx, instance.Id, memoryBytes, spec.CPUCores, spec.Image); err != nil {
		return err
	}
	if err := client.StartComputer(ctx, instance.Id); err != nil && !IsNodeAgentCode(err, "ALREADY_RUNNING") {
		// Start on an already-running container is a no-op on the agent; a
		// real failure here still leaves a created container, so retry.
		return err
	}
	return nil
}

func (cloudComputerHandler) Start(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error {
	return client.StartComputer(ctx, instance.Id)
}

func (cloudComputerHandler) Stop(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error {
	return client.StopComputer(ctx, instance.Id)
}

func (cloudComputerHandler) Restart(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error {
	return client.RestartComputer(ctx, instance.Id)
}

func (cloudComputerHandler) Reset(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error {
	return client.ResetComputer(ctx, instance.Id)
}

func (cloudComputerHandler) Delete(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) error {
	return client.DeleteComputer(ctx, instance.Id)
}

func (cloudComputerHandler) Inspect(ctx context.Context, client *NodeClient, instance *model.CloudResourceInstance) (*ComputerState, error) {
	return client.ComputerStatus(ctx, instance.Id)
}
