package main

import (
	"bytes"
	"encoding/base64"
	"io"
	"net/http"
	"strconv"
	"strings"
)

const fileLimit = 20 << 20

type fileRequest struct {
	ID      int64   `json:"instance_id"`
	Path    string  `json:"path"`
	Content *string `json:"content_base64"`
}

type fileEntry struct {
	Name string `json:"name"`
	Dir  bool   `json:"is_dir"`
	Size int64  `json:"size"`
}

func directoryEntries(data []byte) ([]fileEntry, error) {
	entries := make([]fileEntry, 0)
	for len(data) > 0 {
		row, rest, ok := bytes.Cut(data, []byte{0})
		kind, fields, hasKind := bytes.Cut(row, []byte(" "))
		size, name, hasSize := bytes.Cut(fields, []byte(" "))
		n, err := strconv.ParseInt(string(size), 10, 64)
		if !ok || !hasKind || !hasSize || err != nil || len(name) == 0 || n < 0 {
			return nil, &failure{502, "INVALID_LISTING", "Invalid directory listing"}
		}
		entries = append(entries, fileEntry{Name: string(name), Dir: string(kind) == "d", Size: n})
		data = rest
	}
	return entries, nil
}

func (a *agent) files(r *http.Request, w http.ResponseWriter) (any, error) {
	var req fileRequest
	write := r.Method == http.MethodPut
	list := !write && r.URL.Query().Get("list") == "1"
	if write {
		if err := decode(w, r, &req); err != nil {
			return nil, err
		}
		if req.Content == nil {
			return nil, invalid("Missing content_base64")
		}
	} else {
		q := r.URL.Query()
		id, err := strconv.ParseInt(q.Get("instance_id"), 10, 64)
		if err != nil {
			return nil, invalid("Invalid instance_id")
		}
		req.ID, req.Path = id, q.Get("path")
	}
	if req.ID <= 0 || req.Path == "" || strings.ContainsRune(req.Path, 0) {
		return nil, invalid("Expected instance_id and path")
	}
	tooLarge := &failure{413, "FILE_TOO_LARGE", "File or listing exceeds 20 MiB"}
	cmd := command{cwd: "/config/workspace", stdoutLimit: fileLimit}
	// Paths are positional arguments. File bytes travel over stdin/stdout,
	// avoiding shell expansion, Linux argv limits and TTY transformations.
	switch {
	case write:
		encoded := *req.Content
		if len(encoded) > base64.StdEncoding.EncodedLen(fileLimit) {
			return nil, tooLarge
		}
		size, err := io.Copy(io.Discard, base64.NewDecoder(base64.StdEncoding.Strict(), strings.NewReader(encoded)))
		if err != nil {
			return nil, invalid("Invalid content_base64")
		}
		if size > fileLimit {
			return nil, tooLarge
		}
		cmd.stdin = strings.NewReader(encoded)
		cmd.args = []string{"bash", "-ec", `tmp=$(mktemp -- "$1.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
base64 -d > "$tmp"
[[ $(stat -c %s -- "$tmp") == "$2" ]]
mv -fT -- "$tmp" "$1"`, "write", req.Path, strconv.FormatInt(size, 10)}
	case list:
		cmd.args = []string{"bash", "-ec", `cd -- "$1" && find . -mindepth 1 -maxdepth 1 -printf '%y %s %f\0'`, "list", req.Path}
	default:
		// One extra byte distinguishes exactly-at-limit from oversized, even
		// when the file grows while being read.
		cmd.args = []string{"bash", "-ec", `[[ -f "$1" ]] && head -c "$2" < "$1"`, "read", req.Path, strconv.Itoa(fileLimit + 1)}
	}
	res, err := a.engine.execute(r.Context(), req.ID, cmd)
	if err != nil {
		return nil, err
	}
	if res.stdoutTruncated || len(res.stdout) > fileLimit {
		return nil, tooLarge
	}
	if res.exit != 0 {
		return nil, &failure{422, "FILE_ERROR", "File operation failed"}
	}
	switch {
	case write:
		return map[string]string{"path": req.Path}, nil
	case list:
		entries, err := directoryEntries(res.stdout)
		return map[string]any{"path": req.Path, "entries": entries}, err
	default:
		return map[string]any{"path": req.Path, "content_base64": base64.StdEncoding.EncodeToString(res.stdout), "size": len(res.stdout)}, nil
	}
}
