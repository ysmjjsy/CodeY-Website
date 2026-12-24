package main

import (
	"context"
	"crypto/hmac"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/containerd/errdefs"
	"github.com/moby/moby/client"
)

const version = "1.0.0"

type config struct {
	secret, site, image, network, listen string
}

func loadConfig() (config, error) {
	cfg := config{
		secret:  os.Getenv("CLOUD_NODE_SECRET"),
		site:    os.Getenv("CLOUD_SITE_ID"),
		image:   os.Getenv("CLOUD_COMPUTER_IMAGE"),
		network: os.Getenv("CLOUD_DOCKER_NETWORK"),
		listen:  os.Getenv("CLOUD_LISTEN"),
	}
	if strings.TrimSpace(cfg.secret) == "" {
		return config{}, errors.New("CLOUD_NODE_SECRET is required")
	}
	if cfg.site == "" {
		cfg.site = "codeguys"
	}
	if cfg.image == "" {
		cfg.image = "codeguys/cloud-computer:latest"
	}
	if cfg.network == "" {
		cfg.network = "codey-cloud"
	}
	if cfg.listen == "" {
		cfg.listen = ":3140"
	}
	return cfg, nil
}

// Keep Docker types and the daemon socket out of HTTP and tool handlers.
type engine interface {
	operate(context.Context, string, computerRequest) (computerState, error)
	containers(context.Context) ([]summary, error)
	images(context.Context) ([]string, error)
	count(context.Context) (int, error)
	execute(context.Context, int64, command) (result, error)
}

type agent struct {
	engine         engine
	secret         string
	tickets        ticketStore
	power, screens instanceLocks
}

// Each instance has its own cancellable mutex. Release the entry once both
// the owner and all waiters have left, including cancelled HTTP requests.
type instanceLocks struct {
	mu      sync.Mutex
	entries map[int64]*instanceLock
}

type instanceLock struct {
	held  chan struct{}
	users int
}

func (l *instanceLocks) lock(ctx context.Context, id int64) (func(), error) {
	l.mu.Lock()
	if l.entries == nil {
		l.entries = make(map[int64]*instanceLock)
	}
	entry := l.entries[id]
	if entry == nil {
		entry = &instanceLock{held: make(chan struct{}, 1)}
		l.entries[id] = entry
	}
	entry.users++
	l.mu.Unlock()
	drop := func() {
		l.mu.Lock()
		defer l.mu.Unlock()
		entry.users--
		if entry.users == 0 {
			delete(l.entries, id)
		}
	}
	select {
	case entry.held <- struct{}{}:
		return func() { <-entry.held; drop() }, nil
	case <-ctx.Done():
		drop()
		return nil, ctx.Err()
	}
}

type failure struct {
	status        int
	code, message string
}

func (f *failure) Error() string   { return f.message }
func invalid(message string) error { return &failure{400, "INVALID_REQUEST", message} }

func respond(w http.ResponseWriter, data any, err error) {
	status := http.StatusOK
	body := struct {
		Success bool   `json:"success"`
		Message string `json:"message"`
		Code    string `json:"code,omitempty"`
		Data    any    `json:"data"`
	}{Success: err == nil, Data: data}
	if err != nil {
		var f *failure
		switch {
		case errors.As(err, &f):
		case errors.Is(err, context.DeadlineExceeded), errors.Is(err, context.Canceled):
			f = &failure{504, "NODE_TIMEOUT", "Node operation timed out"}
		case errdefs.IsNotFound(err):
			f = &failure{404, "NOT_FOUND", "Docker resource not found"}
		case errdefs.IsConflict(err):
			f = &failure{409, "CONFLICT", "Docker resource conflict"}
		default:
			// Docker errors can contain command text or container environment.
			log.Printf("Docker operation failed (%T)", err)
			f = &failure{502, "DOCKER_ERROR", "Docker operation failed"}
		}
		status, body.Code, body.Message, body.Data = f.status, f.code, f.message, nil
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func decode(w http.ResponseWriter, r *http.Request, dest any) error {
	limit := int64(1 << 20)
	if r.Method == http.MethodPut {
		limit = 28 << 20
	}
	body := http.MaxBytesReader(w, r.Body, limit)
	dec := json.NewDecoder(body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dest); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			return &failure{413, "BODY_TOO_LARGE", "Request body too large"}
		}
		return invalid("Invalid JSON request")
	}
	if _, err := dec.Token(); err != io.EOF {
		return invalid("Expected one JSON object")
	}
	return nil
}

type endpoint func(*http.Request, http.ResponseWriter) (any, error)

func (a *agent) management(fn endpoint) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if len(r.Header.Values("Authorization")) != 1 || !hmac.Equal([]byte(r.Header.Get("Authorization")), []byte("Bearer "+a.secret)) {
			log.Printf("Node authentication denied for %q", r.RemoteAddr)
			respond(w, nil, &failure{401, "UNAUTHORIZED", "Invalid credentials"})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 50*time.Second)
		defer cancel()
		data, err := fn(r.WithContext(ctx), w)
		respond(w, data, err)
	}
}

func (a *agent) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/computers/exec", a.management(a.exec))
	mux.HandleFunc("POST /v1/computers/screen", a.management(a.screen))
	mux.HandleFunc("GET /v1/computers/files", a.management(a.files))
	mux.HandleFunc("PUT /v1/computers/files", a.management(a.files))
	mux.HandleFunc("POST /v1/computers/{action}", a.management(a.computer))
	mux.HandleFunc("GET /v1/node/status", a.management(func(r *http.Request, _ http.ResponseWriter) (any, error) {
		count, err := a.engine.count(r.Context())
		return map[string]any{"version": version, "container_count": count}, err
	}))
	mux.HandleFunc("GET /v1/node/images", a.management(func(r *http.Request, _ http.ResponseWriter) (any, error) {
		images, err := a.engine.images(r.Context())
		return map[string]any{"images": images}, err
	}))
	mux.HandleFunc("GET /v1/node/containers", a.management(func(r *http.Request, _ http.ResponseWriter) (any, error) {
		items, err := a.engine.containers(r.Context())
		return map[string]any{"containers": items}, err
	}))
	mux.HandleFunc("/cloud-desktop/{id}/{rest...}", a.desktop)
	return mux
}

func newDockerClient() (*client.Client, error) {
	// Request contexts time out ordinary API calls; the SDK also cancels the
	// exec upgrade handshake and exposes the hijacked connection for cleanup.
	return client.New(client.FromEnv, client.WithAPIVersionNegotiation())
}

func serve(cfg config) error {
	cli, err := newDockerClient()
	if err != nil {
		return err
	}
	defer cli.Close()
	a := &agent{engine: &dockerEngine{cli: cli, cfg: cfg}, secret: cfg.secret}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	srv := &http.Server{
		Addr: cfg.listen, Handler: a.routes(), ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 50 * time.Second, IdleTimeout: 90 * time.Second,
	}
	done := make(chan error, 1)
	go func() { done <- srv.ListenAndServe() }()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		stop()
		shutdown, cancel := context.WithTimeout(context.Background(), 55*time.Second)
		defer cancel()
		return srv.Shutdown(shutdown)
	}
}

func main() {
	log.SetFlags(log.LstdFlags | log.LUTC)
	cfg, err := loadConfig()
	if err != nil {
		log.Fatal(err)
	}
	if err := serve(cfg); err != nil {
		log.Fatal(err)
	}
}
