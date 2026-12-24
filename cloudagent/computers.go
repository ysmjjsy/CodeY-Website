package main

import (
	"context"
	"math"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/containerd/errdefs"
	"github.com/moby/moby/api/types/container"
	"github.com/moby/moby/api/types/mount"
	"github.com/moby/moby/api/types/network"
	"github.com/moby/moby/api/types/volume"
	"github.com/moby/moby/client"
)

type dockerEngine struct {
	cli *client.Client
	cfg config
}

type computerRequest struct {
	ID     int64   `json:"instance_id"`
	Memory int64   `json:"memory_bytes"`
	CPU    float64 `json:"cpu_cores"`
	// Image is the plan's pinned image version (镜像版本). It may only name a
	// tag of the repository the operator configured; see config.resolveImage.
	Image string `json:"image"`
}

type summary struct {
	ID        int64  `json:"instance_id"`
	Name      string `json:"name"`
	Running   bool   `json:"running"`
	Paused    bool   `json:"paused"`
	Status    string `json:"status"`
	StartedAt string `json:"started_at"`
}

type computerState struct {
	summary
	Exists       bool `json:"exists"`
	DesktopReady bool `json:"desktop_ready"`
}

func containerName(id int64) string { return "cg-cloud-" + strconv.FormatInt(id, 10) }

func (a *agent) computer(r *http.Request, w http.ResponseWriter) (any, error) {
	var req computerRequest
	if err := decode(w, r, &req); err != nil {
		return nil, err
	}
	if req.ID <= 0 {
		return nil, invalid("Expected a positive instance_id")
	}
	action := r.PathValue("action")
	switch action {
	case "create", "reset":
		if req.Memory < 0 || req.CPU < 0 || req.CPU >= float64(math.MaxInt64)/1e9 || (req.CPU > 0 && req.CPU*1e9 < 1) {
			return nil, invalid("Invalid resource limits")
		}
	case "start", "stop", "restart", "status", "remove", "delete":
	default:
		return nil, &failure{404, "NOT_FOUND", "Unknown operation"}
	}
	unlock, err := a.power.lock(r.Context(), req.ID)
	if err != nil {
		return nil, err
	}
	defer unlock()
	return a.engine.operate(r.Context(), action, req)
}

func (d *dockerEngine) owns(labels map[string]string, id int64) bool {
	return labels["cg.site"] == d.cfg.site && labels["cg.instance"] == strconv.FormatInt(id, 10)
}

func (d *dockerEngine) inspect(ctx context.Context, id int64) (*container.InspectResponse, error) {
	inspected, err := d.cli.ContainerInspect(ctx, containerName(id), client.ContainerInspectOptions{})
	if errdefs.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	info := inspected.Container
	if info.Config == nil || info.State == nil || info.HostConfig == nil ||
		info.Name != "/"+containerName(id) || !d.owns(info.Config.Labels, id) {
		return nil, &failure{409, "CONTAINER_MISMATCH", "Container ownership mismatch"}
	}
	host := info.HostConfig
	if string(host.NetworkMode) != d.cfg.network || info.NetworkSettings == nil || len(info.NetworkSettings.Networks) != 1 ||
		info.NetworkSettings.Networks[d.cfg.network] == nil || host.PublishAllPorts || len(host.PortBindings) != 0 {
		return nil, &failure{409, "NETWORK_MISMATCH", "Unexpected container network or port bindings"}
	}
	return &info, nil
}

func containerSummary(info *container.InspectResponse) summary {
	id, err := strconv.ParseInt(info.Config.Labels["cg.instance"], 10, 64)
	if err != nil || id < 0 {
		id = 0
	}
	return summary{ID: id, Name: strings.TrimPrefix(info.Name, "/"), Running: info.State.Running,
		Paused: info.State.Paused, Status: string(info.State.Status), StartedAt: info.State.StartedAt}
}

func (d *dockerEngine) containers(ctx context.Context) ([]summary, error) {
	listed, err := d.cli.ContainerList(ctx, client.ContainerListOptions{All: true, Filters: client.Filters{}.Add("label", "cg.site="+d.cfg.site)})
	if err != nil {
		return nil, err
	}
	out := make([]summary, 0, len(listed.Items))
	for _, item := range listed.Items {
		// List omits StartedAt. Inspect by immutable Docker ID, including
		// site-labelled orphans with unexpected names or missing IDs.
		inspected, err := d.cli.ContainerInspect(ctx, item.ID, client.ContainerInspectOptions{})
		if errdefs.IsNotFound(err) {
			continue
		}
		if err != nil {
			return nil, err
		}
		info := inspected.Container
		if info.Config.Labels["cg.site"] == d.cfg.site {
			out = append(out, containerSummary(&info))
		}
	}
	return out, nil
}

func (d *dockerEngine) count(ctx context.Context) (int, error) {
	listed, err := d.cli.ContainerList(ctx, client.ContainerListOptions{All: true, Filters: client.Filters{}.Add("name", "^/cg-cloud-")})
	return len(listed.Items), err
}

// Store the original limits and local image ID alongside the persistent
// volume. A reset can then be retried even after removal or a tag change.
type spec struct {
	memory, nanoCPUs int64
	image            string
}

func (d *dockerEngine) volumeSpec(ctx context.Context, req computerRequest, deleting bool) (spec, error) {
	name := containerName(req.ID) + "-config"
	var v volume.Volume
	inspected, err := d.cli.VolumeInspect(ctx, name, client.VolumeInspectOptions{})
	if errdefs.IsNotFound(err) {
		if deleting {
			return spec{}, nil
		}
		image, err := d.cli.ImageInspect(ctx, d.requestedImage(req))
		if err != nil {
			return spec{}, err
		}
		if req.Memory == 0 {
			req.Memory = 2 << 30
		}
		if req.CPU == 0 {
			req.CPU = 1.5
		}
		created, err := d.cli.VolumeCreate(ctx, client.VolumeCreateOptions{Name: name, Labels: map[string]string{
			"cg.site": d.cfg.site, "cg.instance": strconv.FormatInt(req.ID, 10), "cg.image": image.ID,
			"cg.memory": strconv.FormatInt(req.Memory, 10), "cg.nano-cpus": strconv.FormatInt(int64(req.CPU*1e9), 10),
		}})
		if err != nil {
			return spec{}, err
		}
		v = created.Volume
	} else if err != nil {
		return spec{}, err
	} else {
		v = inspected.Volume
	}
	if !d.owns(v.Labels, req.ID) || v.Name != name || v.Driver != "local" || len(v.Options) != 0 {
		return spec{}, &failure{409, "VOLUME_MISMATCH", "Unexpected data volume"}
	}
	if deleting {
		_, err = d.cli.VolumeRemove(ctx, name, client.VolumeRemoveOptions{Force: true})
		if errdefs.IsNotFound(err) {
			err = nil
		}
		return spec{}, err
	}
	memory, memErr := strconv.ParseInt(v.Labels["cg.memory"], 10, 64)
	cpu, cpuErr := strconv.ParseInt(v.Labels["cg.nano-cpus"], 10, 64)
	if memErr != nil || cpuErr != nil || memory <= 0 || cpu <= 0 || v.Labels["cg.image"] == "" {
		return spec{}, &failure{409, "MISSING_SPEC", "Volume has no valid computer specification"}
	}
	return spec{memory, cpu, v.Labels["cg.image"]}, nil
}

func (d *dockerEngine) create(ctx context.Context, id int64, s spec) error {
	name := containerName(id)
	cfg := &container.Config{
		Image:  s.image,
		Labels: map[string]string{"cg.site": d.cfg.site, "cg.instance": strconv.FormatInt(id, 10)},
		Env: []string{"PUID=501", "PGID=20", "CUSTOM_USER=abc", "PASSWORD=" + desktopPassword(d.cfg.secret, id),
			"DISABLE_SUDO=true", "HARDEN_DESKTOP=true", "START_DOCKER=false", "SELKIES_COMMAND_ENABLED=false",
			"SELKIES_CLIPBOARD_ENABLED=false", "SELKIES_ENABLE_BASIC_AUTH=true"},
	}
	host := &container.HostConfig{
		CapDrop: []string{"ALL"}, CapAdd: []string{"SETGID", "SETUID", "CHOWN", "DAC_OVERRIDE", "FOWNER"},
		SecurityOpt: []string{"no-new-privileges"}, Tmpfs: map[string]string{"/tmp": "noexec"}, ShmSize: 1 << 30,
		Resources:   container.Resources{PidsLimit: new(int64(256)), Memory: s.memory, NanoCPUs: s.nanoCPUs},
		Mounts:      []mount.Mount{{Type: mount.TypeVolume, Source: name + "-config", Target: "/config"}},
		NetworkMode: container.NetworkMode(d.cfg.network),
	}
	netConfig := &network.NetworkingConfig{EndpointsConfig: map[string]*network.EndpointSettings{d.cfg.network: {}}}
	created, err := d.cli.ContainerCreate(ctx, client.ContainerCreateOptions{
		Config: cfg, HostConfig: host, NetworkingConfig: netConfig, Name: name,
	})
	if err != nil {
		return err
	}
	_, err = d.cli.ContainerStart(ctx, created.ID, client.ContainerStartOptions{})
	return err
}

func (d *dockerEngine) operate(ctx context.Context, action string, req computerRequest) (computerState, error) {
	id := req.ID
	state := computerState{summary: summary{ID: id, Name: containerName(id), Status: "missing"}}
	info, err := d.inspect(ctx, id)
	if err != nil {
		return state, err
	}
	if info == nil && (action == "start" || action == "stop" || action == "restart") {
		return state, &failure{404, "NOT_FOUND", "Computer not found"}
	}
	switch action {
	case "remove", "delete":
		if info != nil {
			_, err = d.cli.ContainerRemove(ctx, info.ID, client.ContainerRemoveOptions{Force: true})
			if err != nil && !errdefs.IsNotFound(err) {
				return state, err
			}
		}
		if action == "delete" {
			_, err = d.volumeSpec(ctx, req, true)
			return state, err
		}
		return state, nil
	case "create", "reset":
		image, err := d.cfg.resolveImage(req.Image)
		if err != nil {
			return state, err
		}
		req.Image = image
		if action == "reset" || info == nil {
			s, err := d.volumeSpec(ctx, req, false)
			if err != nil {
				return state, err
			}
			if info != nil {
				if _, err := d.cli.ImageInspect(ctx, s.image); err != nil {
					return state, err
				}
				if _, err := d.cli.ContainerRemove(ctx, info.ID, client.ContainerRemoveOptions{Force: true}); err != nil {
					return state, err
				}
			}
			if err := d.create(ctx, id, s); err != nil {
				return state, err
			}
		}
	case "start":
		if !info.State.Running {
			_, err = d.cli.ContainerStart(ctx, info.ID, client.ContainerStartOptions{})
		}
	case "stop":
		if info.State.Running {
			_, err = d.cli.ContainerStop(ctx, info.ID, client.ContainerStopOptions{})
		}
	case "restart":
		_, err = d.cli.ContainerRestart(ctx, info.ID, client.ContainerRestartOptions{})
	}
	if err != nil {
		return state, err
	}
	if action != "status" {
		info, err = d.inspect(ctx, id)
		if err != nil {
			return state, err
		}
		if info == nil {
			return state, &failure{404, "NOT_FOUND", "Computer disappeared"}
		}
	}
	if info == nil {
		return state, nil
	}
	state.Exists, state.summary = true, containerSummary(info)
	state.DesktopReady = state.Running && !state.Paused && desktopReady(ctx, "http://"+state.Name+":3000/")
	return state, nil
}

func (d *dockerEngine) requestedImage(req computerRequest) string {
	if req.Image != "" {
		return req.Image
	}
	return d.cfg.image
}

// images offers only installed tags in the configured repository, never the
// rest of the host's images or a configured tag that has not been pulled.
func (d *dockerEngine) images(ctx context.Context) ([]string, error) {
	listed, err := d.cli.ImageList(ctx, client.ImageListOptions{})
	if err != nil {
		return nil, err
	}
	images := make([]string, 0)
	repo := imageRepository(d.cfg.image)
	for _, item := range listed.Items {
		for _, ref := range item.RepoTags {
			// Docker Hub names can appear with or without the registry prefix.
			// Return the operator's spelling so resolveImage accepts the result.
			if strings.TrimPrefix(imageRepository(ref), "docker.io/") != strings.TrimPrefix(repo, "docker.io/") {
				continue
			}
			if tag, ok := imageTag(ref); ok && !strings.Contains(ref, "@") {
				images = append(images, repo+":"+tag)
			}
		}
		if slices.Contains(item.RepoDigests, d.cfg.image) {
			images = append(images, d.cfg.image)
		}
	}
	slices.Sort(images)
	return slices.Compact(images), nil
}

// imageRepository strips the tag or digest from an image reference.
func imageRepository(image string) string {
	if at := strings.Index(image, "@"); at >= 0 {
		return image[:at]
	}
	lastSlash := strings.LastIndex(image, "/")
	if colon := strings.LastIndex(image, ":"); colon > lastSlash {
		return image[:colon]
	}
	return image
}

// imageTag returns the tag of an image reference, rejecting references that
// carry no tag or a tag outside the OCI tag grammar.
func imageTag(image string) (string, bool) {
	lastSlash := strings.LastIndex(image, "/")
	colon := strings.LastIndex(image, ":")
	if colon <= lastSlash || colon == len(image)-1 {
		return "", false
	}
	tag := image[colon+1:]
	if len(tag) > 128 {
		return "", false
	}
	for i, r := range tag {
		valid := (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == '_' || r == '.' || r == '-'
		if !valid || (i == 0 && (r == '.' || r == '-')) {
			return "", false
		}
	}
	return tag, true
}

// resolveImage picks the image for create and reset. The operator fixes the
// repository through CLOUD_COMPUTER_IMAGE; a plan may select another tag of
// that same repository (its 镜像版本), never a different repository or image.
func (c config) resolveImage(requested string) (string, error) {
	requested = strings.TrimSpace(requested)
	if requested == "" || requested == c.image {
		return c.image, nil
	}
	if strings.Contains(requested, "@") {
		return "", invalid("Image must carry a tag, not a digest")
	}
	if imageRepository(requested) != imageRepository(c.image) {
		return "", invalid("Image must be a tag of the configured computer image")
	}
	if _, ok := imageTag(requested); !ok {
		return "", invalid("Image must carry a valid tag")
	}
	return requested, nil
}

func desktopReady(ctx context.Context, endpoint string) bool {
	// A TCP connection alone can be accepted by a proxy before Webtop is
	// listening. A Basic Auth challenge proves the HTTP server is up.
	ctx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	r, err := http.NewRequestWithContext(ctx, http.MethodHead, endpoint, nil)
	if err != nil {
		return false
	}
	resp, err := desktopTransport.RoundTrip(r)
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusOK
}
