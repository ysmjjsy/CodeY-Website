package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"errors"
	"io"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/moby/moby/api/pkg/stdcopy"
	"github.com/moby/moby/client"
)

const outputLimit = 256 << 10

type command struct {
	args, env   []string
	cwd         string
	stdin       io.Reader
	detach      bool
	stdoutLimit int
}

type result struct {
	stdout, stderr                   []byte
	stdoutTruncated, stderrTruncated bool
	exit                             int
}

// Keep draining the multiplexed stream after either limit is reached so
// the process can exit and the other stream is still read independently.
type limitedOutput struct {
	buf       bytes.Buffer
	limit     int
	truncated bool
}

func (b *limitedOutput) Write(p []byte) (int, error) {
	keep := min(len(p), b.limit-b.buf.Len())
	b.buf.Write(p[:keep])
	if keep < len(p) {
		b.truncated = true
	}
	return len(p), nil
}

func (d *dockerEngine) execute(ctx context.Context, id int64, cmd command) (result, error) {
	info, err := d.inspect(ctx, id)
	if err != nil {
		return result{}, err
	}
	if info == nil {
		return result{}, &failure{404, "NOT_FOUND", "Computer not found"}
	}
	if !info.State.Running || info.State.Paused {
		return result{}, &failure{409, "NOT_RUNNING", "Computer is not running"}
	}
	created, err := d.cli.ExecCreate(ctx, info.ID, client.ExecCreateOptions{
		User: "abc", Cmd: cmd.args, Env: cmd.env, WorkingDir: cmd.cwd,
		AttachStdout: !cmd.detach, AttachStderr: !cmd.detach, AttachStdin: cmd.stdin != nil,
	})
	if err != nil {
		return result{}, err
	}
	if cmd.detach {
		_, err := d.cli.ExecStart(ctx, created.ID, client.ExecStartOptions{Detach: true})
		return result{}, err
	}
	stream, err := d.cli.ExecAttach(ctx, created.ID, client.ExecAttachOptions{})
	if err != nil {
		return result{}, err
	}
	defer stream.Close()
	// Docker hijacks this connection. Request cancellation alone no longer
	// interrupts blocked reads or writes once the upgrade has succeeded.
	stop := context.AfterFunc(ctx, stream.Close)
	defer stop()
	var written chan error
	if cmd.stdin != nil {
		written = make(chan error, 1)
		go func() {
			_, err := io.Copy(stream.Conn, cmd.stdin)
			if err == nil {
				err = stream.CloseWrite()
			}
			if err != nil {
				stream.Close()
			}
			written <- err
		}()
	}
	out := limitedOutput{limit: cmd.stdoutLimit}
	stderr := limitedOutput{limit: outputLimit}
	_, err = stdcopy.StdCopy(&out, &stderr, stream.Reader)
	res := result{stdout: out.buf.Bytes(), stderr: stderr.buf.Bytes(), stdoutTruncated: out.truncated, stderrTruncated: stderr.truncated, exit: -1}
	if err != nil {
		return res, err
	}
	if written != nil {
		if err := <-written; err != nil {
			return res, err
		}
	}
	// EOF can precede Docker recording the exit status by a few milliseconds.
	for {
		status, err := d.cli.ExecInspect(ctx, created.ID, client.ExecInspectOptions{})
		if err != nil {
			return res, err
		}
		if !status.Running {
			res.exit = status.ExitCode
			return res, nil
		}
		select {
		case <-ctx.Done():
			return res, ctx.Err()
		case <-time.After(20 * time.Millisecond):
		}
	}
}

type execRequest struct {
	ID         int64  `json:"instance_id"`
	Command    string `json:"command"`
	Cwd        string `json:"cwd"`
	Timeout    int    `json:"timeout_sec"`
	Background bool   `json:"background"`
}

func (a *agent) exec(r *http.Request, w http.ResponseWriter) (any, error) {
	var req execRequest
	if err := decode(w, r, &req); err != nil {
		return nil, err
	}
	if req.ID <= 0 || strings.TrimSpace(req.Command) == "" || strings.ContainsRune(req.Command, 0) || strings.ContainsRune(req.Cwd, 0) {
		return nil, invalid("Expected instance_id, command and a valid working directory")
	}
	if req.Timeout < 0 || (!req.Background && req.Timeout > 50) {
		return nil, invalid("Use background for commands over 50 seconds")
	}
	cmd := command{cwd: req.Cwd, stdoutLimit: outputLimit}
	if cmd.cwd == "" {
		cmd.cwd = "/config/workspace"
	}
	if req.Background {
		job := rand.Text()
		cmd.detach = true
		cmd.args = []string{"bash", "-c", `mkdir -p /config/workspace/.jobs && exec bash -lc "$1" >> "$2" 2>&1`, "job", req.Command, "/config/workspace/.jobs/" + job + ".log"}
		_, err := a.engine.execute(r.Context(), req.ID, cmd)
		return map[string]string{"job_id": job}, err
	}
	if req.Timeout == 0 {
		req.Timeout = 50
	}
	ctx, cancel := context.WithTimeout(r.Context(), time.Duration(req.Timeout)*time.Second)
	defer cancel()
	// The node deadline limits the HTTP round trip. Also bound the actual
	// foreground process in the tenant, even if Docker loses the connection.
	cmd.args = []string{"timeout", "--signal=KILL", strconv.Itoa(req.Timeout) + "s", "bash", "-lc", req.Command}
	res, err := a.engine.execute(ctx, req.ID, cmd)
	var netErr net.Error
	timedOut := errors.Is(ctx.Err(), context.DeadlineExceeded) || errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &netErr) && netErr.Timeout())
	if timedOut {
		res.exit = -1
	} else if err != nil {
		return nil, err
	}
	return map[string]any{
		"exit_code": res.exit, "stdout": string(res.stdout), "stderr": string(res.stderr), "timed_out": timedOut,
		"stdout_truncated": res.stdoutTruncated, "stderr_truncated": res.stderrTruncated,
	}, nil
}
