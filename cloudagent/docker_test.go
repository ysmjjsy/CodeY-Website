package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/containerd/errdefs"
	"github.com/moby/moby/client"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Opt-in only. Build a disposable Alpine image to exercise the real Docker
// protocol, including stream half-close, without starting a desktop.
func TestDockerLifecycle(t *testing.T) {
	if os.Getenv("CLOUDAGENT_TEST_DOCKER") != "1" {
		t.Skip("requires local Docker and Alpine")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 3*time.Minute)
	defer cancel()
	cli, err := newDockerClient()
	require.NoError(t, err)
	defer cli.Close()
	id := time.Now().UnixNano()
	name := fmt.Sprintf("cloudagent-test-%d", id)
	build := exec.CommandContext(ctx, "docker", "--host", "unix:///var/run/docker.sock", "build", "-t", name, "-")
	build.Stdin = strings.NewReader(`FROM alpine:latest
RUN apk add --no-cache bash coreutils findutils && adduser -D -h /config -u 501 abc && mkdir /config/workspace && chown abc /config/workspace
CMD ["sleep", "600"]
`)
	logs, err := build.CombinedOutput()
	require.NoError(t, err, string(logs))
	defer func() { _, err := cli.ImageRemove(ctx, name, client.ImageRemoveOptions{}); assert.NoError(t, err) }()
	nw, err := cli.NetworkCreate(ctx, name, client.NetworkCreateOptions{})
	require.NoError(t, err)
	defer func() { _, err := cli.NetworkRemove(ctx, nw.ID, client.NetworkRemoveOptions{}); assert.NoError(t, err) }()
	d := &dockerEngine{cli: cli, cfg: config{site: name, image: name, network: name, secret: testSecret}}
	req := computerRequest{ID: id, Memory: 128 << 20, CPU: 0.5}
	defer func() { _, err := d.operate(ctx, "delete", req); assert.NoError(t, err) }()
	state, err := d.operate(ctx, "create", req)
	require.NoError(t, err)
	require.True(t, state.Running)
	assert.False(t, state.DesktopReady)
	info, err := d.inspect(ctx, id)
	require.NoError(t, err)
	require.NotNil(t, info)
	assert.Equal(t, int64(256), *info.HostConfig.PidsLimit)
	assert.Equal(t, []string{"ALL"}, []string(info.HostConfig.CapDrop))
	var caps []string
	for _, capName := range info.HostConfig.CapAdd {
		caps = append(caps, strings.TrimPrefix(capName, "CAP_"))
	}
	assert.ElementsMatch(t, []string{"SETUID", "SETGID", "CHOWN", "FOWNER", "DAC_OVERRIDE"}, caps)
	assert.Contains(t, info.HostConfig.SecurityOpt, "no-new-privileges")
	assert.Equal(t, int64(1<<30), info.HostConfig.ShmSize)
	assert.Equal(t, "noexec", info.HostConfig.Tmpfs["/tmp"])
	assert.Contains(t, info.Config.Env, "PASSWORD="+desktopPassword(testSecret, id))
	assert.Len(t, info.NetworkSettings.Networks, 1)
	assert.Empty(t, info.HostConfig.PortBindings)
	all, err := d.containers(ctx)
	require.NoError(t, err)
	assert.Equal(t, []summary{state.summary}, all)
	other := &dockerEngine{cli: cli, cfg: config{site: "other", network: name}}
	_, err = other.operate(ctx, "delete", req)
	require.Error(t, err)
	a := (&agent{engine: d, secret: testSecret}).routes()
	request := func(method, path string, body map[string]any) map[string]any {
		t.Helper()
		if body != nil {
			body["instance_id"] = id
		}
		data, err := json.Marshal(body)
		require.NoError(t, err)
		w := callAPI(a, method, "/v1/computers/"+path, string(data))
		require.Equal(t, 200, w.Code, w.Body.String())
		var out struct {
			Data map[string]any `json:"data"`
		}
		require.NoError(t, json.Unmarshal(w.Body.Bytes(), &out))
		return out.Data
	}
	res := request("POST", "exec", map[string]any{"command": "id -un; printf err >&2; exit 7"})
	assert.Equal(t, "abc\n", res["stdout"])
	assert.Equal(t, "err", res["stderr"])
	assert.Equal(t, float64(7), res["exit_code"])
	path := "a \"b\"\n$(false)"
	encoded := base64.StdEncoding.EncodeToString([]byte(strings.Repeat("\x00\x01abc", 65536)))
	request("PUT", "files", map[string]any{"path": path, "content_base64": encoded})
	listing := request("GET", fmt.Sprintf("files?instance_id=%d&list=1&path=.", id), nil)
	assert.Equal(t, []any{map[string]any{"name": path, "is_dir": false, "size": float64(5 * 65536)}}, listing["entries"])
	res = request("POST", "exec", map[string]any{"command": "sleep 10", "timeout_sec": 1})
	assert.Equal(t, true, res["timed_out"])
	request("POST", "stop", map[string]any{})
	assert.Equal(t, false, request("POST", "create", map[string]any{})["running"])
	for _, action := range []string{"start", "restart", "reset"} {
		assert.Equal(t, true, request("POST", action, map[string]any{})["running"])
	}
	reset, err := d.inspect(ctx, id)
	require.NoError(t, err)
	require.NotNil(t, reset)
	assert.NotEqual(t, info.ID, reset.ID)
	assert.Equal(t, req.Memory, reset.HostConfig.Memory)
	assert.Equal(t, int64(500000000), reset.HostConfig.NanoCPUs)
	read := request("GET", fmt.Sprintf("files?instance_id=%d&path=%s", id, url.QueryEscape(path)), nil)
	assert.Equal(t, encoded, read["content_base64"])
	for range 2 {
		request("POST", "remove", map[string]any{})
	}
	assert.Equal(t, false, request("POST", "status", map[string]any{})["exists"])
	_, err = cli.VolumeInspect(ctx, containerName(id)+"-config", client.VolumeInspectOptions{})
	require.NoError(t, err)
	request("POST", "delete", map[string]any{})
	_, err = cli.VolumeInspect(ctx, containerName(id)+"-config", client.VolumeInspectOptions{})
	assert.True(t, errdefs.IsNotFound(err))
}
