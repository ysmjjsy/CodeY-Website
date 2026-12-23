package controller

import (
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service/cloudresource"
	"github.com/QuantumNous/new-api/setting/system_setting"

	"github.com/gin-gonic/gin"
)

const (
	// cloudSyncBudget bounds one exec call including any auto_start wait, per
	// §6.10: the wait for the desktop to become ready is part of the 50-second
	// synchronous limit.
	cloudSyncBudget = 50 * time.Second
	// cloudFileMaxBytes is the node agent's per-file limit.
	cloudFileMaxBytes = 20 * 1024 * 1024
	// cloudReadyPollInterval is how often the auto_start wait asks the node.
	cloudReadyPollInterval = 400 * time.Millisecond
	// cloudCommandMaxBytes bounds one exec command line.
	cloudCommandMaxBytes = 16 * 1024
)

// writeCloudNodeCallError maps a node agent failure to an HTTP answer. Business
// rejections from the agent keep a CLOUD_* code; unreachable or slow nodes
// answer 502/504 so callers can retry.
func writeCloudNodeCallError(c *gin.Context, err error) {
	var agentErr *cloudresource.NodeAgentError
	if errors.As(err, &agentErr) {
		status, code := http.StatusConflict, constant.CloudErrCodeInvalidState
		if agentErr.StatusCode == http.StatusNotFound || agentErr.Code == "NOT_FOUND" || agentErr.Code == "INSTANCE_NOT_FOUND" {
			status, code = http.StatusNotFound, constant.CloudErrCodeNotFound
		} else if agentErr.StatusCode == http.StatusBadGateway || agentErr.StatusCode == http.StatusServiceUnavailable || agentErr.StatusCode == http.StatusGatewayTimeout {
			status, code = http.StatusBadGateway, constant.CloudErrCodeNodeOffline
		}
		message := strings.TrimSpace(agentErr.Message)
		if message == "" {
			message = "The cloud node rejected the request"
		}
		common.ApiErrorStatus(c, status, common.NewMessage(message), gin.H{"code": code})
		return
	}
	if errors.Is(err, context.DeadlineExceeded) || errors.Is(err, context.Canceled) {
		writeCloudBusinessError(c, http.StatusGatewayTimeout, constant.CloudErrCodeTimeout, "The cloud computer request timed out")
		return
	}
	common.SysError(common.LogText("cloud node request failed: %s", err.Error()))
	writeCloudBusinessError(c, http.StatusBadGateway, constant.CloudErrCodeNodeOffline, "The cloud node is not reachable")
}

// cloudNodeClientFor resolves the node agent client for an instance.
func cloudNodeClientFor(c *gin.Context, instance *model.CloudResourceInstance) (*cloudresource.NodeClient, bool) {
	config := cloudresource.ActiveConfig()
	if !config.Configured() {
		writeCloudBusinessError(c, http.StatusServiceUnavailable, constant.CloudErrCodeNodeOffline, "The cloud node is not configured")
		return nil, false
	}
	if instance.NodeId <= 0 {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeNotReady, "The cloud computer is not assigned to a node yet")
		return nil, false
	}
	node, err := model.GetCloudNode(instance.NodeId)
	if err != nil {
		writeCloudBusinessError(c, http.StatusServiceUnavailable, constant.CloudErrCodeNodeOffline, "The cloud node is not available")
		return nil, false
	}
	return cloudresource.NewNodeClient(node.ApiUrl, config.NodeSecret), true
}

// cloudCallBudget clamps one node call to the remaining part of the request's
// sync budget, so the auto_start wait and the call together never exceed it.
func cloudCallBudget(deadline time.Time, max time.Duration) time.Duration {
	remaining := time.Until(deadline)
	if remaining < max {
		return remaining
	}
	return max
}

// waitCloudDesktopReady polls the node until the instance's desktop reports
// ready, then completes the starting → running transition.
func waitCloudDesktopReady(c *gin.Context, instance *model.CloudResourceInstance, client *cloudresource.NodeClient, deadline time.Time) bool {
	for {
		statusCtx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Second)
		state, err := client.ComputerStatus(statusCtx, instance.Id)
		cancel()
		if err == nil && state != nil && state.Exists && state.Running && state.DesktopReady {
			if _, completeErr := cloudresource.CompleteCloudStart(instance.Id, common.GetTimestamp()); completeErr != nil {
				common.SysError(common.LogText("failed to complete cloud instance %d start: %s", instance.Id, completeErr.Error()))
			}
			return true
		}
		if time.Until(deadline) <= 2*time.Second {
			writeCloudBusinessError(c, http.StatusGatewayTimeout, constant.CloudErrCodeNotReady, "The cloud computer is still starting")
			return false
		}
		select {
		case <-c.Request.Context().Done():
			writeCloudBusinessError(c, http.StatusGatewayTimeout, constant.CloudErrCodeNotReady, "The cloud computer is still starting")
			return false
		case <-time.After(cloudReadyPollInterval):
		}
	}
}

// ensureCloudInstanceReadyForRequest makes sure the instance is running before
// an exec/files/screen call. With autoStart it starts a stopped instance, waits
// for the desktop to become ready within the request's sync budget, and
// completes the transition.
func ensureCloudInstanceReadyForRequest(c *gin.Context, instance *model.CloudResourceInstance, autoStart bool, deadline time.Time) (*cloudresource.NodeClient, bool) {
	client, ok := cloudNodeClientFor(c, instance)
	if !ok {
		return nil, false
	}
	switch instance.Status {
	case constant.CloudInstanceStatusRunning:
		return client, true
	case constant.CloudInstanceStatusStopped:
		if !autoStart {
			writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The cloud computer is not running")
			return nil, false
		}
		transitioned, err := model.TransitionCloudInstance(instance.Id, constant.CloudInstanceStatusStopped, constant.CloudInstanceStatusStarting,
			map[string]any{"last_error": "", "next_attempt_at": int64(0)})
		if err != nil {
			writeCloudModelError(c, err)
			return nil, false
		}
		if transitioned {
			wakeCloudPower()
		} else {
			reloaded, reloadErr := model.GetCloudResourceInstance(instance.Id)
			if reloadErr != nil {
				writeCloudModelError(c, reloadErr)
				return nil, false
			}
			if reloaded.Status != constant.CloudInstanceStatusStarting && reloaded.Status != constant.CloudInstanceStatusRunning {
				writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The cloud computer is not running")
				return nil, false
			}
		}
		return client, waitCloudDesktopReady(c, instance, client, deadline)
	case constant.CloudInstanceStatusStarting:
		if !autoStart {
			writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The cloud computer is not running")
			return nil, false
		}
		return client, waitCloudDesktopReady(c, instance, client, deadline)
	default:
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The cloud computer is not running")
		return nil, false
	}
}

// CreateCloudInstanceDesktopUrl signs a fresh 60-second desktop ticket and
// returns the public /cloud-desktop/<id>/ URL to open in a browser tab. The
// ticket is never stored server-side.
func CreateCloudInstanceDesktopUrl(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	if instance.Status != constant.CloudInstanceStatusRunning {
		writeCloudBusinessError(c, http.StatusConflict, constant.CloudErrCodeInvalidState, "The cloud computer is not running")
		return
	}
	if _, nodeOK := cloudNodeClientFor(c, instance); !nodeOK {
		return
	}
	config := cloudresource.ActiveConfig()
	payload, signature, expiresAt, err := cloudresource.SignDesktopTicket(config.NodeSecret, instance.Id, userId, common.GetTimestamp())
	if err != nil {
		common.SysError(common.LogText("failed to sign desktop ticket for cloud instance %d: %s", instance.Id, err.Error()))
		writeCloudBusinessError(c, http.StatusInternalServerError, constant.CloudErrCodeInvalidState, "Failed to create the desktop link")
		return
	}
	base := cloudresource.DesktopBaseUrl(config, system_setting.ServerAddress)
	if base == "" {
		writeCloudBusinessError(c, http.StatusServiceUnavailable, constant.CloudErrCodeNodeOffline, "The desktop address is not configured")
		return
	}
	url := cloudresource.BuildDesktopUrl(base, instance.Id, payload, signature)
	common.ApiSuccess(c, gin.H{
		"url":        url,
		"expires_at": expiresAt,
		"expires_in": cloudresource.DesktopTicketTTLSeconds,
	})
}

type cloudExecRequest struct {
	Command    string `json:"command"`
	Cwd        string `json:"cwd"`
	TimeoutSec int    `json:"timeout_sec"`
	Background bool   `json:"background"`
	AutoStart  bool   `json:"auto_start"`
}

// CloudInstanceExec runs a command inside the instance. Synchronous calls are
// capped at about 50 seconds including any auto_start wait; background jobs
// return a job id whose log lands in /config/workspace/.jobs/<id>.log.
func CloudInstanceExec(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	var req cloudExecRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	if strings.TrimSpace(req.Command) == "" || len(req.Command) > cloudCommandMaxBytes {
		writeCloudInvalidParams(c)
		return
	}
	if len(req.Cwd) > 1024 || req.TimeoutSec < 0 || req.TimeoutSec > 600 || (!req.Background && req.TimeoutSec > 50) {
		writeCloudInvalidParams(c)
		return
	}
	deadline := time.Now().Add(cloudSyncBudget)
	client, ok := ensureCloudInstanceReadyForRequest(c, instance, req.AutoStart, deadline)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	cancel := func() {}
	if req.Background {
		ctx, cancel = context.WithTimeout(ctx, cloudCallBudget(deadline, 20*time.Second))
	} else {
		ctx, cancel = context.WithDeadline(ctx, deadline)
	}
	defer cancel()
	result, err := client.Exec(ctx, cloudresource.ExecRequest{
		InstanceId: instance.Id,
		Command:    req.Command,
		Cwd:        req.Cwd,
		TimeoutSec: req.TimeoutSec,
		Background: req.Background,
	})
	if err != nil {
		writeCloudNodeCallError(c, err)
		return
	}
	common.ApiSuccess(c, result)
}

// CloudInstanceFiles lists a directory (?path=&list=1) or reads one file.
func CloudInstanceFiles(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	path := c.Query("path")
	if len(path) > 1024 {
		writeCloudInvalidParams(c)
		return
	}
	listMode := c.Query("list") == "1" || c.Query("list") == "true"
	deadline := time.Now().Add(cloudSyncBudget)
	client, ok := ensureCloudInstanceReadyForRequest(c, instance, c.Query("auto_start") == "1" || c.Query("auto_start") == "true", deadline)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), cloudCallBudget(deadline, 30*time.Second))
	defer cancel()
	if listMode {
		list, err := client.ListFiles(ctx, instance.Id, path)
		if err != nil {
			writeCloudNodeCallError(c, err)
			return
		}
		common.ApiSuccess(c, list)
		return
	}
	content, err := client.ReadFile(ctx, instance.Id, path)
	if err != nil {
		writeCloudNodeCallError(c, err)
		return
	}
	common.ApiSuccess(c, content)
}

type cloudWriteFileRequest struct {
	Path          string `json:"path"`
	ContentBase64 string `json:"content_base64"`
	AutoStart     bool   `json:"auto_start"`
}

// CloudInstanceWriteFile writes one base64-encoded file (up to 20 MB) into the
// instance.
func CloudInstanceWriteFile(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	var req cloudWriteFileRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	if strings.TrimSpace(req.Path) == "" || len(req.Path) > 1024 {
		writeCloudInvalidParams(c)
		return
	}
	if len(req.ContentBase64) > base64.StdEncoding.EncodedLen(cloudFileMaxBytes) {
		writeCloudBusinessError(c, http.StatusRequestEntityTooLarge, constant.CloudErrCodeInvalidState, "The file exceeds the 20 MB limit")
		return
	}
	if _, err := base64.StdEncoding.DecodeString(req.ContentBase64); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	deadline := time.Now().Add(cloudSyncBudget)
	client, ok := ensureCloudInstanceReadyForRequest(c, instance, req.AutoStart, deadline)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), cloudCallBudget(deadline, 40*time.Second))
	defer cancel()
	if err := client.WriteFile(ctx, instance.Id, req.Path, req.ContentBase64); err != nil {
		writeCloudNodeCallError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"path": req.Path})
}

// CloudInstanceScreen forwards one CUA screen action to the instance's desktop.
func CloudInstanceScreen(c *gin.Context) {
	userId := c.GetInt("id")
	instance, ok := loadOwnedCloudInstance(c, userId)
	if !ok {
		return
	}
	body := map[string]any{}
	if err := common.DecodeJson(c.Request.Body, &body); err != nil {
		writeCloudInvalidParams(c)
		return
	}
	action, _ := body["action"].(string)
	action = strings.TrimSpace(action)
	if action == "" || len(action) > 64 {
		writeCloudInvalidParams(c)
		return
	}
	autoStart, _ := body["auto_start"].(bool)
	args := make(map[string]any, len(body))
	for key, value := range body {
		switch key {
		case "action", "auto_start", "instance_id":
			continue
		default:
			args[key] = value
		}
	}
	deadline := time.Now().Add(cloudSyncBudget)
	client, ok := ensureCloudInstanceReadyForRequest(c, instance, autoStart, deadline)
	if !ok {
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), cloudCallBudget(deadline, 40*time.Second))
	defer cancel()
	result, err := client.Screen(ctx, instance.Id, action, args)
	if err != nil {
		writeCloudNodeCallError(c, err)
		return
	}
	common.ApiSuccess(c, result)
}
