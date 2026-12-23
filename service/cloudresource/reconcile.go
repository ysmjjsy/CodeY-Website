package cloudresource

import (
	"context"
	"strconv"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"

	"github.com/bytedance/gopkg/util/gopool"
)

const (
	cloudHeartbeatInterval     = 30 * time.Second
	cloudHeartbeatTimeout      = 10 * time.Second
	cloudUnknownNotifyInterval = time.Hour
)

// ReconcileSummary counts what one reconcile sweep found and fixed.
type ReconcileSummary struct {
	Nodes             int `json:"nodes"`
	PowerFixed        int `json:"power_fixed"`
	ContainersRemoved int `json:"containers_removed"`
	ContainersStopped int `json:"containers_stopped"`
	Unknown           int `json:"unknown"`
	Errors            int `json:"errors"`
}

var (
	unknownNotifyMu   sync.Mutex
	unknownNotifySeen = map[string]time.Time{}
)

// shouldNotifyUnknownContainer rate-limits the administrator notice per
// container name, since the reconcile sweep runs every few minutes.
func shouldNotifyUnknownContainer(key string, now time.Time) bool {
	unknownNotifyMu.Lock()
	defer unknownNotifyMu.Unlock()
	if last, ok := unknownNotifySeen[key]; ok && now.Sub(last) < cloudUnknownNotifyInterval {
		return false
	}
	unknownNotifySeen[key] = now
	return true
}

// RunReconcileSweep compares each node's labelled containers against the
// database following §6.8 and B4 of the design:
//
//   - lifecycle state is authoritative in the database; Docker's actual state
//     only corrects the running/stopped power state;
//   - failed, canceled and deleted instances lose their container (never their
//     data volume; only the deleting state deletes volumes);
//   - a site-labelled container unknown to the database is stopped and the
//     administrators are notified, and is never deleted automatically.
func RunReconcileSweep(ctx context.Context, now int64) (ReconcileSummary, error) {
	var summary ReconcileSummary
	if !activeConfig.Configured() {
		return summary, nil
	}
	nodes, err := model.ListCloudNodes()
	if err != nil {
		return summary, err
	}
	for i := range nodes {
		if ctx.Err() != nil {
			return summary, ctx.Err()
		}
		node := &nodes[i]
		if node.ApiUrl == "" {
			continue
		}
		summary.Nodes++
		reconcileNode(ctx, node, now, &summary)
	}
	return summary, nil
}

func reconcileNode(ctx context.Context, node *model.CloudNode, now int64, summary *ReconcileSummary) {
	client := NewNodeClient(node.ApiUrl, activeConfig.NodeSecret)
	listed, err := client.Containers(ctx)
	if err != nil {
		summary.Errors++
		logCloud(common.LogText("reconcile: failed to list containers on node %d", node.Id), err)
		return
	}
	containers := make(map[int]*ContainerSummary, len(listed.Containers))
	// Site-labelled containers without a usable cg.instance label are unknown
	// to the database too, but the per-instance API cannot address them.
	var unidentified []*ContainerSummary
	for i := range listed.Containers {
		container := &listed.Containers[i]
		if container.InstanceId > 0 {
			containers[container.InstanceId] = container
		} else {
			unidentified = append(unidentified, container)
		}
	}
	instances, err := model.ListCloudInstancesByNode(node.Id)
	if err != nil {
		summary.Errors++
		logCloud(common.LogText("reconcile: failed to list instances for node %d", node.Id), err)
		return
	}
	for i := range instances {
		if ctx.Err() != nil {
			return
		}
		instance := &instances[i]
		container := containers[instance.Id]
		if container != nil {
			delete(containers, instance.Id)
		}
		reconcileInstance(ctx, node, client, instance, container, summary)
	}
	for id, container := range containers {
		if ctx.Err() != nil {
			return
		}
		reconcileUnknownContainer(ctx, node, client, id, container, now, summary)
	}
	for _, container := range unidentified {
		if ctx.Err() != nil {
			return
		}
		reconcileUnknownContainer(ctx, node, client, 0, container, now, summary)
	}
}

func reconcileInstance(ctx context.Context, node *model.CloudNode, client *NodeClient, instance *model.CloudResourceInstance, container *ContainerSummary, summary *ReconcileSummary) {
	switch instance.Status {
	case constant.CloudInstanceStatusFailed, constant.CloudInstanceStatusCanceled, constant.CloudInstanceStatusDeleted:
		// Terminal instances must not keep running containers. Only the
		// container is removed; the data volume is deleted solely by the
		// deleting state through DeleteComputer.
		if container == nil {
			return
		}
		if err := client.RemoveComputer(ctx, instance.Id); err != nil {
			summary.Errors++
			logCloud(common.LogText("reconcile: failed to remove container of terminal instance %d", instance.Id), err)
			return
		}
		summary.ContainersRemoved++
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
			map[string]any{"action": "remove_terminal_container", "status": instance.Status, "node_id": node.Id})
	case constant.CloudInstanceStatusExpired:
		if container == nil || (!container.Running && !container.Paused) {
			return
		}
		if err := client.StopComputer(ctx, instance.Id); err != nil {
			summary.Errors++
			logCloud(common.LogText("reconcile: failed to stop expired instance %d", instance.Id), err)
			return
		}
		summary.ContainersStopped++
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
			map[string]any{"action": "stop_expired_container", "node_id": node.Id})
	case constant.CloudInstanceStatusRunning:
		if container == nil {
			// The container is gone; the database can no longer claim the
			// instance is running.
			transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusRunning, constant.CloudInstanceStatusStopped, map[string]any{})
			if err != nil {
				logCloud(common.LogText("reconcile: failed to mark instance %d stopped", instance.Id), err)
				return
			}
			if transitioned {
				summary.PowerFixed++
				model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
					map[string]any{"action": "missing_container", "node_id": node.Id})
			}
			return
		}
		if container.Running || container.Paused {
			return
		}
		if err := client.StartComputer(ctx, instance.Id); err != nil {
			summary.Errors++
			logCloud(common.LogText("reconcile: failed to start container of running instance %d", instance.Id), err)
			return
		}
		summary.PowerFixed++
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
			map[string]any{"action": "start_container", "node_id": node.Id})
	case constant.CloudInstanceStatusStopped:
		if container == nil || (!container.Running && !container.Paused) {
			return
		}
		if err := client.StopComputer(ctx, instance.Id); err != nil {
			summary.Errors++
			logCloud(common.LogText("reconcile: failed to stop container of stopped instance %d", instance.Id), err)
			return
		}
		summary.PowerFixed++
		model.RecordCloudEvent(instance.Id, instance.OrderId, constant.CloudEventReconcileMismatch, constant.CloudEventActorSystem, 0,
			map[string]any{"action": "stop_container", "node_id": node.Id})
	}
}

func reconcileUnknownContainer(ctx context.Context, node *model.CloudNode, client *NodeClient, instanceId int, container *ContainerSummary, now int64, summary *ReconcileSummary) {
	action := "reported"
	if container.Running || container.Paused {
		if instanceId <= 0 {
			// No usable cg.instance label: the container cannot be stopped
			// through the per-instance API, so it is reported and left alone.
			action = "unidentified"
		} else if err := client.StopComputer(ctx, instanceId); err != nil {
			summary.Errors++
			action = "stop_failed"
			logCloud(common.LogText("reconcile: failed to stop unknown container %s on node %d", container.Name, node.Id), err)
		} else {
			summary.ContainersStopped++
			action = "stopped"
		}
	}
	summary.Unknown++
	model.RecordCloudEvent(0, 0, constant.CloudEventUnknownContainer, constant.CloudEventActorSystem, 0,
		map[string]any{"node_id": node.Id, "container": container.Name, "instance_id": instanceId, "action": action})
	if shouldNotifyUnknownContainer(strconv.Itoa(node.Id)+":"+container.Name, time.Unix(now, 0)) {
		notifyCloudUnknownContainer(container.Name, instanceId, activeConfig.SiteId)
	}
}

// StartCloudNodeHeartbeat starts the 30-second heartbeat timer on the master
// node. The heartbeat only feeds the online display; capacity is always counted
// from the database.
func StartCloudNodeHeartbeat() {
	if !common.IsMasterNode {
		return
	}
	if !activeConfig.Configured() {
		return
	}
	gopool.Go(func() {
		// Last reachability per node, so an unreachable node is logged once per
		// state change instead of every 30 seconds.
		reachable := map[int]bool{}
		beat := func() {
			nodes, err := model.ListCloudNodes()
			if err != nil {
				logCloud(common.LogText("heartbeat: failed to list cloud nodes"), err)
				return
			}
			for i := range nodes {
				node := &nodes[i]
				if node.ApiUrl == "" {
					continue
				}
				ctx, cancel := context.WithTimeout(context.Background(), cloudHeartbeatTimeout)
				_, err := NewNodeClient(node.ApiUrl, activeConfig.NodeSecret).Status(ctx)
				cancel()
				if err != nil {
					if reachable[node.Id] {
						logCloud(common.LogText("heartbeat: cloud node %d became unreachable", node.Id), err)
					}
					reachable[node.Id] = false
					continue
				}
				reachable[node.Id] = true
				model.TouchCloudNodeHeartbeat(node.Id, common.GetTimestamp())
			}
		}
		beat()
		ticker := time.NewTicker(cloudHeartbeatInterval)
		defer ticker.Stop()
		for range ticker.C {
			beat()
		}
	})
}
