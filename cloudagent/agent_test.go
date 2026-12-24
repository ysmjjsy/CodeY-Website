package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/moby/moby/client"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const testSecret = "test-node-secret"

func callAPI(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	r.Header.Set("Authorization", "Bearer "+testSecret)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestSecretRequiredAndBearer(t *testing.T) {
	for _, secret := range []string{"", "  "} {
		t.Setenv("CLOUD_NODE_SECRET", secret)
		_, err := loadConfig()
		require.Error(t, err)
	}
	a := (&agent{secret: testSecret}).routes()
	for _, route := range []string{"GET /v1/node/status", "GET /v1/node/images", "GET /v1/node/containers", "POST /v1/computers/remove", "POST /v1/computers/exec", "POST /v1/computers/screen", "GET /v1/computers/files", "PUT /v1/computers/files"} {
		method, path, _ := strings.Cut(route, " ")
		r := httptest.NewRequest(method, path, nil)
		r.Header.Set("Authorization", "Bearer wrong")
		w := httptest.NewRecorder()
		a.ServeHTTP(w, r)
		assert.Equal(t, 401, w.Code, route)
		assert.NotContains(t, w.Body.String(), testSecret)
	}
	for _, body := range []string{`{"instance_id":-1}`, `{"instance_id":2,"name":"other"}`, `{"instance_id":1} {}`} {
		assert.Equal(t, 400, callAPI(a, "POST", "/v1/computers/delete", body).Code)
	}
}

func TestTicketAndPassword(t *testing.T) {
	const now = 1700000000
	const payload = "42|5|1700000060|aabbcc"
	const sig = "3c6c244922b844d6a5918ee36babd766dee3124dc387293bb4f84ca9f1a574a6"
	assert.Equal(t, "d26d84f85f2280ef90f88384", desktopPassword(testSecret, 42))
	assert.NotEqual(t, desktopPassword(testSecret, 41), desktopPassword(testSecret, 42))
	assert.Equal(t, sig, sign(testSecret, payload))
	var tickets ticketStore
	assert.False(t, tickets.consume(testSecret, "42", payload, sig, now+60))
	assert.False(t, tickets.consume(testSecret, "42", payload, sig, now-1))
	assert.False(t, tickets.consume(testSecret, "43", payload, sig, now))
	assert.False(t, tickets.consume(testSecret, "42", payload+"b", sig, now))
	assert.False(t, tickets.consume(testSecret, "42", payload, sig+"b", now))
	var wg sync.WaitGroup
	var accepted atomic.Int32
	for range 2 {
		wg.Go(func() {
			if tickets.consume(testSecret, "42", payload, sig, now) {
				accepted.Add(1)
			}
		})
	}
	wg.Wait()
	assert.Equal(t, int32(1), accepted.Load())
	const reused = "42|6|1700000050|aabbcc"
	assert.False(t, tickets.consume(testSecret, "42", reused, sign(testSecret, reused), now))
}

func TestTicketExchangeAndCookie(t *testing.T) {
	h := (&agent{secret: testSecret}).routes()
	const path = "/cloud-desktop/42/assets/file%2Fname"
	now := time.Now().Unix()
	payload := fmt.Sprintf("42|5|%d|abc", now+60)
	target := path + "?lang=en&ticket=" + url.QueryEscape(payload) + "&sig=" + sign(testSecret, payload)
	w := callAPI(h, "GET", target, "")
	require.Equal(t, 302, w.Code)
	assert.Equal(t, path+"?lang=en", w.Header().Get("Location"))
	assert.Equal(t, "no-store", w.Header().Get("Cache-Control"))
	assert.Equal(t, "no-referrer", w.Header().Get("Referrer-Policy"))
	cookies := w.Result().Cookies()
	require.Len(t, cookies, 1)
	c := cookies[0]
	assert.Equal(t, "cg_desktop_42", c.Name)
	assert.Equal(t, "/cloud-desktop/42/", c.Path)
	assert.True(t, c.HttpOnly && c.Secure)
	assert.Equal(t, http.SameSiteLaxMode, c.SameSite)
	assert.Equal(t, 43200, c.MaxAge)
	assert.True(t, validCookie(testSecret, "42", c.Value, c.Expires.Unix()-1))
	assert.False(t, validCookie(testSecret, "42", c.Value, c.Expires.Unix()))
	assert.False(t, validCookie(testSecret, "42", c.Value+"0", now))
	assert.False(t, validCookie(testSecret, "43", c.Value, now))
	assert.Equal(t, 401, callAPI(h, "GET", target, "").Code)
	assert.Equal(t, 401, callAPI(h, "GET", path, "").Code)
	r := httptest.NewRequest("GET", path, nil)
	r.AddCookie(c)
	r.Header.Set("Origin", "https://other.example")
	r.Header.Set("Upgrade", "websocket")
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	assert.Equal(t, 401, w.Code)
}

func TestDesktopRewrite(t *testing.T) {
	r := httptest.NewRequest("GET", "https://example.org/cloud-desktop/42/ws%2Fpart?a=b", nil)
	r.Header.Set("Cookie", "cg_desktop_42=private; website=private")
	r.Header.Set("Authorization", "Bearer private")
	r.Header.Set("Upgrade", "websocket")
	r.Header.Set("Connection", "Upgrade")
	p := &httputil.ProxyRequest{In: r, Out: r.Clone(r.Context())}
	desktopProxy(testSecret, 42, "/cloud-desktop/42").Rewrite(p)
	assert.Equal(t, "http://cg-cloud-42:3000/ws%2Fpart?a=b", p.Out.URL.String())
	assert.Equal(t, "cg-cloud-42:3000", p.Out.Host)
	assert.Empty(t, p.Out.Header.Values("Cookie"))
	assert.Equal(t, "websocket", p.Out.Header.Get("Upgrade"))
	user, password, ok := p.Out.BasicAuth()
	assert.True(t, ok)
	assert.Equal(t, "abc", user)
	assert.Equal(t, desktopPassword(testSecret, 42), password)
}

func TestDesktopWebSocketUpgrade(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "/socket", r.URL.Path)
		assert.Empty(t, r.Header.Get("Cookie"))
		user, password, ok := r.BasicAuth()
		assert.True(t, ok)
		assert.Equal(t, "abc", user)
		assert.Equal(t, desktopPassword(testSecret, 42), password)
		conn, read, err := http.NewResponseController(w).Hijack()
		require.NoError(t, err)
		defer conn.Close()
		_, err = conn.Write([]byte("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n"))
		require.NoError(t, err)
		data := make([]byte, 4)
		_, err = io.ReadFull(read, data)
		require.NoError(t, err)
		_, err = conn.Write(append([]byte("echo "), data...))
		require.NoError(t, err)
	}))
	defer backend.Close()
	proxy := desktopProxy(testSecret, 42, "/cloud-desktop/42")
	proxy.Rewrite = func(p *httputil.ProxyRequest) {
		p.Out.URL.Path = "/socket"
		p.Out.URL.Scheme, p.Out.URL.Host = "http", strings.TrimPrefix(backend.URL, "http://")
		p.Out.Host = p.Out.URL.Host
		p.Out.Header.Del("Cookie")
		p.Out.SetBasicAuth("abc", desktopPassword(testSecret, 42))
	}
	frontend := httptest.NewServer(proxy)
	defer frontend.Close()
	clientConn, err := net.Dial("tcp", strings.TrimPrefix(frontend.URL, "http://"))
	require.NoError(t, err)
	defer clientConn.Close()
	require.NoError(t, clientConn.SetDeadline(time.Now().Add(3*time.Second)))
	_, err = fmt.Fprintf(clientConn, "GET /cloud-desktop/42/socket HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n", strings.TrimPrefix(frontend.URL, "http://"))
	require.NoError(t, err)
	reader := bufio.NewReader(clientConn)
	resp, err := http.ReadResponse(reader, &http.Request{Method: "GET"})
	require.NoError(t, err)
	assert.Equal(t, http.StatusSwitchingProtocols, resp.StatusCode)
	_, err = clientConn.Write([]byte("ping"))
	require.NoError(t, err)
	reply := make([]byte, 9)
	_, err = io.ReadFull(reader, reply)
	require.NoError(t, err)
	assert.Equal(t, "echo ping", string(reply))
}

func TestExecOutputTruncation(t *testing.T) {
	out := limitedOutput{limit: 256 << 10}
	p := bytes.Repeat([]byte("a"), 256<<10)
	n, err := out.Write(p)
	require.NoError(t, err)
	assert.Equal(t, len(p), n)
	assert.False(t, out.truncated)
	n, err = out.Write([]byte("extra"))
	require.NoError(t, err)
	assert.Equal(t, 5, n)
	assert.True(t, out.truncated)
	assert.Equal(t, p, out.buf.Bytes())
}

type fakeEngine struct {
	engine
	run func(context.Context, int64, command) (result, error)
}

func (f fakeEngine) execute(ctx context.Context, id int64, cmd command) (result, error) {
	return f.run(ctx, id, cmd)
}

func TestExecModes(t *testing.T) {
	const path = "/v1/computers/exec"
	a := &agent{secret: testSecret}
	h := a.routes()
	assert.Equal(t, 400, callAPI(h, "POST", path, `{"instance_id":42,"command":"true","timeout_sec":51}`).Code)
	a.engine = fakeEngine{run: func(ctx context.Context, id int64, c command) (result, error) {
		assert.Equal(t, int64(42), id)
		deadline, ok := ctx.Deadline()
		assert.True(t, ok && time.Until(deadline) <= 50*time.Second)
		assert.Equal(t, "/config/workspace", c.cwd)
		return result{stdout: []byte("partial"), stderrTruncated: true}, context.DeadlineExceeded
	}}
	w := callAPI(h, "POST", path, `{"instance_id":42,"command":"sleep 100"}`)
	assert.JSONEq(t, `{"success":true,"message":"","data":{"exit_code":-1,"stdout":"partial","stderr":"","timed_out":true,"stdout_truncated":false,"stderr_truncated":true}}`, w.Body.String())
	var logFile string
	a.engine = fakeEngine{run: func(_ context.Context, _ int64, c command) (result, error) {
		assert.True(t, c.detach)
		logFile = c.args[len(c.args)-1]
		return result{}, nil
	}}
	w = callAPI(h, "POST", path, `{"instance_id":42,"command":"sleep 100","background":true,"timeout_sec":100}`)
	var body struct {
		Data struct {
			Job string `json:"job_id"`
		} `json:"data"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	require.NotEmpty(t, body.Data.Job)
	assert.Equal(t, "/config/workspace/.jobs/"+body.Data.Job+".log", logFile)
}

func TestFiles(t *testing.T) {
	const path = "/v1/computers/files"
	a := &agent{secret: testSecret}
	h := a.routes()
	assert.Equal(t, 400, callAPI(h, "PUT", path, `{"instance_id":2,"path":"f","content_base64":"!!!!"}`).Code)
	assert.Equal(t, 400, callAPI(h, "PUT", path, `{"instance_id":2,"path":"f"}`).Code)
	a.engine = fakeEngine{run: func(_ context.Context, _ int64, c command) (result, error) {
		return result{stdout: []byte("d 4   -a\n\t\x00f 5 x\"y\x00")}, nil
	}}
	w := callAPI(h, "GET", path+"?instance_id=2&path=.&list=1", "")
	assert.JSONEq(t, `{"success":true,"message":"","data":{"path":".","entries":[{"name":"  -a\n\t","size":4,"is_dir":true},{"name":"x\"y","size":5,"is_dir":false}]}}`, w.Body.String())
	a.engine = fakeEngine{run: func(_ context.Context, _ int64, c command) (result, error) {
		return result{stdoutTruncated: true}, nil
	}}
	assert.Equal(t, 413, callAPI(h, "GET", path+"?instance_id=2&path=f", "").Code)
}

func TestScreen(t *testing.T) {
	const path = "/v1/computers/screen"
	for _, tc := range []struct{ body, tool, fields string }{
		{`"action":"click","x":0,"y":1,"button":"right","double":true`, "click", `"button":"right","count":2,"x":0,"y":1`},
		{`"action":"type","text":"Hi"`, "type_text", `"text":"Hi","literal":true`},
		{`"action":"scroll","direction":"up","amount":2,"x":3,"y":4`, "scroll", `"direction":"up","amount":2,"x":3,"y":4`},
		{`"action":"click","x":0,"y":1,"count":3`, "click", `"button":"left","count":3,"x":0,"y":1`},
		{`"action":"type_text","text":"Hi"`, "type_text", `"text":"Hi","literal":true`},
		{`"action":"press_key","key":"enter"`, "press_key", `"key":"enter"`},
		{`"action":"press_key","key":"s","modifiers":["ctrl"]`, "hotkey", `"keys":["ctrl","s"]`},
		{`"action":"scroll","direction":"down","amount":3`, "scroll", `"direction":"down","amount":3`},
		{`"action":"key","keys":["enter"]`, "press_key", `"key":"enter"`},
		{`"action":"key","keys":["ctrl","s"]`, "hotkey", `"keys":["ctrl","s"]`},
		{`"action":"launch_app","name":"xterm"`, "launch_app", `"name":"xterm"`},
		{`"action":"screenshot"`, "get_desktop_state", `"max_image_dimension":1024`},
	} {
		t.Run(tc.tool, func(t *testing.T) {
			engine := fakeEngine{run: func(_ context.Context, _ int64, cmd command) (result, error) {
				assert.Equal(t, []string{"cua-driver", "call", "--socket", "/config/.cua/driver.sock", tc.tool}, cmd.args)
				body, err := io.ReadAll(cmd.stdin)
				require.NoError(t, err)
				extra := `"session":"desktop"`
				if tc.tool != "launch_app" && tc.tool != "get_desktop_state" {
					extra += `,"scope":"desktop","delivery_mode":"foreground"`
				}
				assert.JSONEq(t, "{"+extra+","+tc.fields+"}", string(body))
				if tc.tool == "get_desktop_state" {
					var pngData bytes.Buffer
					require.NoError(t, png.Encode(&pngData, image.NewGray(image.Rect(0, 0, 1024, 576))))
					return result{stdout: []byte(fmt.Sprintf(`{"screenshot_png_b64":"%s","frame_scale":1.5625}`, base64.StdEncoding.EncodeToString(pngData.Bytes())))}, nil
				}
				return result{stdout: []byte(`{"summary":"sent"}`)}, nil
			}}
			h := (&agent{secret: testSecret, engine: engine}).routes()
			w := callAPI(h, "POST", path, `{"instance_id":1,`+tc.body+`}`)
			require.Equal(t, 200, w.Code, w.Body.String())
			if tc.tool == "get_desktop_state" {
				assert.Contains(t, w.Body.String(), `"width":1024`)
				assert.Contains(t, w.Body.String(), `"height":576`)
				assert.Contains(t, w.Body.String(), `"scale":1.5625`)
				assert.Contains(t, w.Body.String(), `"image_base64":"iVBOR`)
			} else {
				assert.Contains(t, w.Body.String(), `"message":"sent"`)
			}
		})
	}
}

func TestNodeImagesOnlyOffersInstalledComputerTags(t *testing.T) {
	docker := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, "GET", r.Method)
		assert.True(t, strings.HasSuffix(r.URL.Path, "/images/json"))
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `[
			{"RepoTags":["registry:5000/desktop:v2", "other:latest", "registry:5000/desktop:v1"]},
			{"RepoTags":["registry:5000/desktop:v1", "registry:5000/desktop-tools:latest", "<none>:<none>"]},
			{"RepoTags":null}
		]`)
	}))
	defer docker.Close()
	cli, err := client.New(client.WithHost("tcp://"+strings.TrimPrefix(docker.URL, "http://")), client.WithAPIVersion("1.48"))
	require.NoError(t, err)
	defer cli.Close()
	d := &dockerEngine{cli: cli, cfg: config{image: "registry:5000/desktop:latest"}}
	h := (&agent{secret: testSecret, engine: d}).routes()
	w := callAPI(h, "GET", "/v1/node/images", "")
	require.Equal(t, 200, w.Code)
	assert.JSONEq(t, `{"success":true,"message":"","data":{"images":["registry:5000/desktop:v1","registry:5000/desktop:v2"]}}`, w.Body.String())
	d.cfg.image = "missing:latest"
	w = callAPI(h, "GET", "/v1/node/images", "")
	assert.JSONEq(t, `{"success":true,"message":"","data":{"images":[]}}`, w.Body.String())
}

func TestResolveImageKeepsOperatorRepository(t *testing.T) {
	cfg := config{image: "registry.example.com:5000/codeguys/cloud-computer:latest"}
	cases := []struct {
		name      string
		requested string
		want      string
		wantErr   bool
	}{
		{"empty uses the operator image", "", cfg.image, false},
		{"same reference is kept", cfg.image, cfg.image, false},
		{"another tag of the same repository is allowed", "registry.example.com:5000/codeguys/cloud-computer:0.83.0", "registry.example.com:5000/codeguys/cloud-computer:0.83.0", false},
		{"another repository is rejected", "codeguys/cloud-computer:0.83.0", "", true},
		{"another tag on a different repository is rejected", "registry.example.com:5000/other/cloud-computer:0.83.0", "", true},
		{"digest references are rejected", "registry.example.com:5000/codeguys/cloud-computer@sha256:abc", "", true},
		{"a tag without value is rejected", "registry.example.com:5000/codeguys/cloud-computer:", "", true},
		{"a tag with invalid characters is rejected", "registry.example.com:5000/codeguys/cloud-computer:bad tag", "", true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := cfg.resolveImage(tc.requested)
			if tc.wantErr {
				require.Error(t, err)
				return
			}
			require.NoError(t, err)
			assert.Equal(t, tc.want, got)
		})
	}
}
