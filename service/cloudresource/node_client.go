package cloudresource

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
)

// NodeAgentError is a structured failure returned by the node agent.
type NodeAgentError struct {
	StatusCode int
	Code       string
	Message    string
}

func (err *NodeAgentError) Error() string {
	if err.Code != "" {
		return fmt.Sprintf("node agent error (%d %s): %s", err.StatusCode, err.Code, err.Message)
	}
	return fmt.Sprintf("node agent error (%d): %s", err.StatusCode, err.Message)
}

// IsNodeAgentCode reports whether an error is a node agent rejection with the
// given machine-readable code.
func IsNodeAgentCode(err error, code string) bool {
	var agentErr *NodeAgentError
	return errors.As(err, &agentErr) && agentErr.Code == code
}

type nodeEnvelope struct {
	Success bool              `json:"success"`
	Message string            `json:"message"`
	Code    string            `json:"code"`
	Data    common.RawMessage `json:"data"`
}

// NodeClient talks to one node agent over its bearer-authenticated API.
type NodeClient struct {
	baseUrl string
	secret  string
	client  *http.Client
}

// NewNodeClient builds a client for one node's API URL.
func NewNodeClient(baseUrl, secret string) *NodeClient {
	return &NodeClient{
		baseUrl: strings.TrimRight(baseUrl, "/"),
		secret:  secret,
		client:  &http.Client{Timeout: 65 * time.Second},
	}
}

// ActiveNodeClient returns a client for the configured node agent.
func ActiveNodeClient() (*NodeClient, error) {
	config := activeConfig
	if config.NodeUrl == "" || config.NodeSecret == "" {
		return nil, errors.New("cloud node agent is not configured (CLOUD_NODE_URL / CLOUD_NODE_SECRET)")
	}
	return NewNodeClient(config.NodeUrl, config.NodeSecret), nil
}

func (client *NodeClient) do(ctx context.Context, method, path string, body any, out any) error {
	var reader io.Reader
	if body != nil {
		data, err := common.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(data)
	}
	req, err := http.NewRequestWithContext(ctx, method, client.baseUrl+path, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+client.secret)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := client.client.Do(req)
	if err != nil {
		return fmt.Errorf("node agent request failed: %w", err)
	}
	defer resp.Body.Close()
	payload, err := io.ReadAll(io.LimitReader(resp.Body, 32<<20))
	if err != nil {
		return fmt.Errorf("node agent response read failed: %w", err)
	}
	var envelope nodeEnvelope
	if err := common.Unmarshal(payload, &envelope); err != nil {
		if resp.StatusCode >= 400 {
			return &NodeAgentError{StatusCode: resp.StatusCode, Message: strings.TrimSpace(string(payload))}
		}
		return fmt.Errorf("node agent response decode failed: %w", err)
	}
	if resp.StatusCode >= 400 || !envelope.Success {
		return &NodeAgentError{StatusCode: resp.StatusCode, Code: envelope.Code, Message: envelope.Message}
	}
	if out != nil && len(envelope.Data) > 0 {
		if err := common.Unmarshal(envelope.Data, out); err != nil {
			return fmt.Errorf("node agent data decode failed: %w", err)
		}
	}
	return nil
}

// ComputerState is the node agent's answer to a status request.
type ComputerState struct {
	Exists       bool   `json:"exists"`
	Running      bool   `json:"running"`
	Paused       bool   `json:"paused"`
	Status       string `json:"status"`
	StartedAt    string `json:"started_at"`
	DesktopReady bool   `json:"desktop_ready"`
}

// ContainerSummary is one site-labelled container on a node.
type ContainerSummary struct {
	InstanceId int    `json:"instance_id"`
	Name       string `json:"name"`
	Running    bool   `json:"running"`
	Paused     bool   `json:"paused"`
	Status     string `json:"status"`
	StartedAt  string `json:"started_at"`
}

// NodeContainers is the node agent's list of site-labelled containers.
type NodeContainers struct {
	Containers []ContainerSummary `json:"containers"`
}

// ExecRequest runs a command inside the container as user abc.
type ExecRequest struct {
	InstanceId int    `json:"instance_id"`
	Command    string `json:"command"`
	Cwd        string `json:"cwd,omitempty"`
	TimeoutSec int    `json:"timeout_sec,omitempty"`
	Background bool   `json:"background,omitempty"`
}

// ExecResult is the synchronous exec answer. stdout and stderr are already
// truncated to 256 KB by the agent.
type ExecResult struct {
	JobId           string `json:"job_id,omitempty"`
	ExitCode        int    `json:"exit_code"`
	Stdout          string `json:"stdout"`
	Stderr          string `json:"stderr"`
	StdoutTruncated bool   `json:"stdout_truncated"`
	StderrTruncated bool   `json:"stderr_truncated"`
	TimedOut        bool   `json:"timed_out"`
}

// FileEntry is one directory listing row.
type FileEntry struct {
	Name  string `json:"name"`
	IsDir bool   `json:"is_dir"`
	Size  int64  `json:"size"`
}

// FileList is a directory listing.
type FileList struct {
	Path    string      `json:"path"`
	Entries []FileEntry `json:"entries"`
}

// FileContent is a file read answer.
type FileContent struct {
	Path          string `json:"path"`
	ContentBase64 string `json:"content_base64"`
	Size          int64  `json:"size"`
}

// ScreenResult carries the agent's answer for one screen action. Screenshots
// return base64 PNG plus the original and scaled dimensions.
type ScreenResult struct {
	Action      string  `json:"action"`
	ImageBase64 string  `json:"image_base64,omitempty"`
	Width       int     `json:"width,omitempty"`
	Height      int     `json:"height,omitempty"`
	Scale       float64 `json:"scale,omitempty"`
	Message     string  `json:"message,omitempty"`
	Output      any     `json:"output,omitempty"`
}

// NodeStatus is the agent's health answer.
type NodeStatus struct {
	Version        string `json:"version"`
	ContainerCount int    `json:"container_count"`
}

type computerRequest struct {
	InstanceId int `json:"instance_id"`
}

type createComputerRequest struct {
	InstanceId  int     `json:"instance_id"`
	MemoryBytes int64   `json:"memory_bytes,omitempty"`
	CpuCores    float64 `json:"cpu_cores,omitempty"`
	Image       string  `json:"image,omitempty"`
}

func (client *NodeClient) computerAction(ctx context.Context, action string, instanceId int, extra any) error {
	path := "/v1/computers/" + action
	if extra == nil {
		return client.do(ctx, http.MethodPost, path, computerRequest{InstanceId: instanceId}, nil)
	}
	return client.do(ctx, http.MethodPost, path, extra, nil)
}

// CreateComputer creates (idempotently) the container for one instance.
func (client *NodeClient) CreateComputer(ctx context.Context, instanceId int, memoryBytes int64, cpuCores float64, image string) error {
	return client.computerAction(ctx, "create", instanceId, createComputerRequest{
		InstanceId:  instanceId,
		MemoryBytes: memoryBytes,
		CpuCores:    cpuCores,
		Image:       image,
	})
}

func (client *NodeClient) StartComputer(ctx context.Context, instanceId int) error {
	return client.computerAction(ctx, "start", instanceId, nil)
}

func (client *NodeClient) StopComputer(ctx context.Context, instanceId int) error {
	return client.computerAction(ctx, "stop", instanceId, nil)
}

func (client *NodeClient) RestartComputer(ctx context.Context, instanceId int) error {
	return client.computerAction(ctx, "restart", instanceId, nil)
}

// ResetComputer removes the container while keeping the data volume, then
// recreates it from the pinned image.
func (client *NodeClient) ResetComputer(ctx context.Context, instanceId int) error {
	return client.computerAction(ctx, "reset", instanceId, nil)
}

// DeleteComputer removes the container and the data volume.
func (client *NodeClient) DeleteComputer(ctx context.Context, instanceId int) error {
	return client.computerAction(ctx, "delete", instanceId, nil)
}

// RemoveComputer removes the container only (idempotently), keeping the data
// volume. The reconcile worker uses it for terminal instances, which must
// never lose their data volume outside the deleting state.
func (client *NodeClient) RemoveComputer(ctx context.Context, instanceId int) error {
	return client.computerAction(ctx, "remove", instanceId, nil)
}

// ComputerStatus reports the actual container state.
func (client *NodeClient) ComputerStatus(ctx context.Context, instanceId int) (*ComputerState, error) {
	var state ComputerState
	if err := client.do(ctx, http.MethodPost, "/v1/computers/status", computerRequest{InstanceId: instanceId}, &state); err != nil {
		return nil, err
	}
	return &state, nil
}

// Exec runs a command in the container.
func (client *NodeClient) Exec(ctx context.Context, request ExecRequest) (*ExecResult, error) {
	var result ExecResult
	if err := client.do(ctx, http.MethodPost, "/v1/computers/exec", request, &result); err != nil {
		return nil, err
	}
	return &result, nil
}

// ListFiles lists a directory in the container.
func (client *NodeClient) ListFiles(ctx context.Context, instanceId int, path string) (*FileList, error) {
	query := url.Values{}
	query.Set("instance_id", strconv.Itoa(instanceId))
	query.Set("path", path)
	query.Set("list", "1")
	var list FileList
	if err := client.do(ctx, http.MethodGet, "/v1/computers/files?"+query.Encode(), nil, &list); err != nil {
		return nil, err
	}
	return &list, nil
}

// ReadFile reads one file (base64 content) from the container.
func (client *NodeClient) ReadFile(ctx context.Context, instanceId int, path string) (*FileContent, error) {
	query := url.Values{}
	query.Set("instance_id", strconv.Itoa(instanceId))
	query.Set("path", path)
	var content FileContent
	if err := client.do(ctx, http.MethodGet, "/v1/computers/files?"+query.Encode(), nil, &content); err != nil {
		return nil, err
	}
	return &content, nil
}

// WriteFile writes one base64-encoded file into the container.
func (client *NodeClient) WriteFile(ctx context.Context, instanceId int, path, contentBase64 string) error {
	body := map[string]any{
		"instance_id":    instanceId,
		"path":           path,
		"content_base64": contentBase64,
	}
	return client.do(ctx, http.MethodPut, "/v1/computers/files", body, nil)
}

// Screen forwards one CUA screen action to the container's driver.
func (client *NodeClient) Screen(ctx context.Context, instanceId int, action string, args map[string]any) (*ScreenResult, error) {
	body := map[string]any{"instance_id": instanceId, "action": action}
	for key, value := range args {
		body[key] = value
	}
	var result ScreenResult
	if err := client.do(ctx, http.MethodPost, "/v1/computers/screen", body, &result); err != nil {
		return nil, err
	}
	return &result, nil
}

// ComputerImages lists the installed references the agent permits for provisioning.
func (client *NodeClient) ComputerImages(ctx context.Context) ([]string, error) {
	var result struct {
		Images []string `json:"images"`
	}
	if err := client.do(ctx, http.MethodGet, "/v1/node/images", nil, &result); err != nil {
		return nil, err
	}
	if result.Images == nil {
		return nil, errors.New("cloud node returned no image inventory")
	}
	return result.Images, nil
}

// Status reads the agent's health answer for heartbeats.
func (client *NodeClient) Status(ctx context.Context) (*NodeStatus, error) {
	var status NodeStatus
	if err := client.do(ctx, http.MethodGet, "/v1/node/status", nil, &status); err != nil {
		return nil, err
	}
	return &status, nil
}

// Containers lists every container labelled with this site's id. The
// reconcile worker compares it against the database; containers carrying our
// label but unknown to the database are only ever stopped, never deleted.
func (client *NodeClient) Containers(ctx context.Context) (*NodeContainers, error) {
	var containers NodeContainers
	if err := client.do(ctx, http.MethodGet, "/v1/node/containers", nil, &containers); err != nil {
		return nil, err
	}
	return &containers, nil
}
