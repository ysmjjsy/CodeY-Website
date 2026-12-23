package cloudresource

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// fakeCloudNode answers the node agent endpoints the reconcile sweep calls and
// records every computer action it receives.
type fakeCloudNode struct {
	mu         sync.Mutex
	containers []ContainerSummary
	calls      []string
}

func (agent *fakeCloudNode) snapshotCalls() []string {
	agent.mu.Lock()
	defer agent.mu.Unlock()
	return append([]string(nil), agent.calls...)
}

func (agent *fakeCloudNode) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	writeEnvelope := func(data any) {
		body, err := common.Marshal(map[string]any{"success": true, "data": data})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_, _ = w.Write(body)
	}
	switch {
	case r.Method == http.MethodGet && r.URL.Path == "/v1/node/containers":
		writeEnvelope(NodeContainers{Containers: agent.containers})
	case r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path, "/v1/computers/"):
		action := strings.TrimPrefix(r.URL.Path, "/v1/computers/")
		var request computerRequest
		_ = common.DecodeJson(r.Body, &request)
		agent.mu.Lock()
		agent.calls = append(agent.calls, action+":"+strconv.Itoa(request.InstanceId))
		agent.mu.Unlock()
		writeEnvelope(nil)
	default:
		http.NotFound(w, r)
	}
}

func setupReconcileTest(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, db.AutoMigrate(&model.User{}, &model.CloudResourcePlan{}, &model.CloudResourceOrder{},
		&model.CloudResourceInstance{}, &model.CloudNode{}, &model.CloudResourceEvent{}))
	previousDB, previousLogDB := model.DB, model.LOG_DB
	previousConfig := ActiveConfig()
	previousRedis, previousMemoryCache := common.RedisEnabled, common.MemoryCacheEnabled
	model.DB, model.LOG_DB = db, db
	common.RedisEnabled = false
	common.MemoryCacheEnabled = false
	SetConfig(Config{NodeSecret: "reconcile-secret", SiteId: "testsite"})
	t.Cleanup(func() {
		model.DB, model.LOG_DB = previousDB, previousLogDB
		common.RedisEnabled, common.MemoryCacheEnabled = previousRedis, previousMemoryCache
		SetConfig(previousConfig)
		_ = sqlDB.Close()
	})
	return db
}

func TestReconcileSweepFollowsDesignRules(t *testing.T) {
	db := setupReconcileTest(t)
	agent := &fakeCloudNode{}
	server := httptest.NewServer(agent)
	defer server.Close()

	node := &model.CloudNode{Name: "node-a", ApiUrl: server.URL, Capacity: 10, Status: constant.CloudNodeStatusEnabled}
	require.NoError(t, db.Create(node).Error)
	nextOrder := 1
	makeInstance := func(status string) *model.CloudResourceInstance {
		instance := &model.CloudResourceInstance{UserId: 1, OrderId: nextOrder, PlanId: 1, NodeId: node.Id, Name: status, Status: status}
		nextOrder++
		require.NoError(t, db.Create(instance).Error)
		return instance
	}
	failed := makeInstance(constant.CloudInstanceStatusFailed)
	canceled := makeInstance(constant.CloudInstanceStatusCanceled)
	deleted := makeInstance(constant.CloudInstanceStatusDeleted)
	expired := makeInstance(constant.CloudInstanceStatusExpired)
	missing := makeInstance(constant.CloudInstanceStatusRunning)
	asleep := makeInstance(constant.CloudInstanceStatusRunning)
	awake := makeInstance(constant.CloudInstanceStatusStopped)
	queued := makeInstance(constant.CloudInstanceStatusQueued)

	agent.containers = []ContainerSummary{
		{InstanceId: failed.Id, Name: "codey-failed", Running: true},
		{InstanceId: canceled.Id, Name: "codey-canceled", Running: true},
		{InstanceId: deleted.Id, Name: "codey-deleted", Running: false},
		{InstanceId: expired.Id, Name: "codey-expired", Running: true},
		{InstanceId: asleep.Id, Name: "codey-asleep", Running: false},
		{InstanceId: awake.Id, Name: "codey-awake", Running: true},
		{InstanceId: queued.Id, Name: "codey-queued", Running: true},
		{InstanceId: 9001, Name: "codey-unknown", Running: true},
		{InstanceId: 0, Name: "unlabelled", Running: true},
	}

	summary, err := RunReconcileSweep(context.Background(), 1_800_000_000)
	require.NoError(t, err)
	assert.Equal(t, 1, summary.Nodes)
	assert.Equal(t, 3, summary.ContainersRemoved, "failed, canceled and deleted instances lose their container")
	assert.Equal(t, 2, summary.ContainersStopped, "expired and unknown containers are stopped")
	assert.Equal(t, 2, summary.Unknown, "an unknown instance id and an unidentified site-labelled container are both reported")
	assert.Equal(t, 3, summary.PowerFixed, "running/stopped mismatches are corrected in both directions")
	assert.Zero(t, summary.Errors)

	calls := agent.snapshotCalls()
	assert.ElementsMatch(t, []string{
		"remove:" + strconv.Itoa(failed.Id),
		"remove:" + strconv.Itoa(canceled.Id),
		"remove:" + strconv.Itoa(deleted.Id),
		"stop:" + strconv.Itoa(expired.Id),
		"stop:" + strconv.Itoa(awake.Id),
		"stop:9001",
		"start:" + strconv.Itoa(asleep.Id),
	}, calls)
	for _, call := range calls {
		assert.False(t, strings.HasPrefix(call, "delete:"), "reconcile must never delete a container or its volume: %s", call)
	}

	status := func(instance *model.CloudResourceInstance) string {
		var stored model.CloudResourceInstance
		require.NoError(t, db.First(&stored, instance.Id).Error)
		return stored.Status
	}
	assert.Equal(t, constant.CloudInstanceStatusFailed, status(failed))
	assert.Equal(t, constant.CloudInstanceStatusCanceled, status(canceled))
	assert.Equal(t, constant.CloudInstanceStatusDeleted, status(deleted))
	assert.Equal(t, constant.CloudInstanceStatusExpired, status(expired), "reconcile never reactivates an expired instance")
	assert.Equal(t, constant.CloudInstanceStatusStopped, status(missing), "a running instance whose container vanished is marked stopped")
	assert.Equal(t, constant.CloudInstanceStatusRunning, status(asleep))
	assert.Equal(t, constant.CloudInstanceStatusStopped, status(awake))
	assert.Equal(t, constant.CloudInstanceStatusQueued, status(queued), "reconcile never touches lifecycle states it does not own")

	var mismatch, unknown int64
	require.NoError(t, db.Model(&model.CloudResourceEvent{}).Where("type = ?", constant.CloudEventReconcileMismatch).Count(&mismatch).Error)
	require.NoError(t, db.Model(&model.CloudResourceEvent{}).Where("type = ?", constant.CloudEventUnknownContainer).Count(&unknown).Error)
	assert.EqualValues(t, 7, mismatch)
	assert.EqualValues(t, 2, unknown)
	var unidentified model.CloudResourceEvent
	require.NoError(t, db.Where("type = ? AND payload LIKE ?", constant.CloudEventUnknownContainer, "%unlabelled%").First(&unidentified).Error)
	assert.Contains(t, unidentified.Payload, `"action":"unidentified"`)
}

func TestDesktopTicketSignsInstanceAndExpiry(t *testing.T) {
	const now int64 = 1_800_000_000
	payload, signature, expiresAt, err := SignDesktopTicket("node-secret", 12, 34, now)
	require.NoError(t, err)
	assert.Equal(t, now+DesktopTicketTTLSeconds, expiresAt)
	parts := strings.Split(payload, "|")
	require.Len(t, parts, 4)
	assert.Equal(t, "12", parts[0])
	assert.Equal(t, "34", parts[1])
	assert.Equal(t, strconv.FormatInt(expiresAt, 10), parts[2])
	mac := hmac.New(sha256.New, []byte("node-secret"))
	mac.Write([]byte(payload))
	assert.Equal(t, hex.EncodeToString(mac.Sum(nil)), signature)

	secondPayload, secondSignature, _, err := SignDesktopTicket("node-secret", 12, 34, now)
	require.NoError(t, err)
	assert.NotEqual(t, payload, secondPayload, "each ticket carries a fresh nonce")
	assert.NotEqual(t, signature, secondSignature)
	_, otherSignature, _, err := SignDesktopTicket("other-secret", 12, 34, now)
	require.NoError(t, err)
	assert.NotEqual(t, signature, otherSignature)
	_, _, _, err = SignDesktopTicket("", 12, 34, now)
	require.Error(t, err)

	desktopUrl := BuildDesktopUrl("https://cloud.example.com/", 12, payload, signature)
	assert.True(t, strings.HasPrefix(desktopUrl, "https://cloud.example.com/cloud-desktop/12/?"))
	parsed, err := url.Parse(desktopUrl)
	require.NoError(t, err)
	assert.Equal(t, payload, parsed.Query().Get("ticket"))
	assert.Equal(t, signature, parsed.Query().Get("sig"))

	assert.Equal(t, "https://desktop.example.com", DesktopBaseUrl(Config{DesktopBaseUrl: "https://desktop.example.com"}, "https://site.example.com"))
	assert.Equal(t, "https://site.example.com", DesktopBaseUrl(Config{}, "https://site.example.com/"))
}

func TestResourceHandlerRegistryDispatchesByResourceType(t *testing.T) {
	handler, ok := ResourceHandlerFor(constant.CloudResourceTypeCloudComputer)
	require.True(t, ok, "the cloud computer resource type must have a handler")
	require.NotNil(t, handler)
	_, ok = ResourceHandlerFor("unknown_resource_type")
	assert.False(t, ok, "unsupported resource types must not resolve to a handler")
}
