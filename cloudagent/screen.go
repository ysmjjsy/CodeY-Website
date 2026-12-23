package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image/png"
	"net/http"
	"slices"
	"strings"
)

const driverSocket = "/config/.cua/driver.sock"

type screenRequest struct {
	ID        int64    `json:"instance_id"`
	Action    string   `json:"action"`
	X         *int     `json:"x"`
	Y         *int     `json:"y"`
	Button    string   `json:"button"`
	Double    bool     `json:"double"`
	Count     int      `json:"count"`
	Text      string   `json:"text"`
	Key       string   `json:"key"`
	Keys      []string `json:"keys"`
	Modifiers []string `json:"modifiers"`
	Direction string   `json:"direction"`
	Amount    int      `json:"amount"`
	Name      string   `json:"name"`
}

func (req screenRequest) driverCall() (command, error) {
	// CUA remembers the most recent scaled capture for this session and
	// maps subsequent desktop x/y from screenshot pixels to screen pixels.
	args := map[string]any{"session": "desktop"}
	tool := req.Action
	switch req.Action {
	case "screenshot":
		tool = "get_desktop_state"
		args["max_image_dimension"] = 1024
	case "launch_app":
		if strings.TrimSpace(req.Name) == "" {
			return command{}, invalid("Expected application name")
		}
		args["name"] = req.Name
	case "click", "scroll", "type", "type_text", "key", "press_key":
		args["delivery_mode"], args["scope"] = "foreground", "desktop"
	default:
		return command{}, invalid("Unsupported screen action")
	}
	if req.Action == "click" {
		if req.X == nil || req.Y == nil || *req.X < 0 || *req.Y < 0 {
			return command{}, invalid("Expected nonnegative x and y")
		}
		args["x"], args["y"] = *req.X, *req.Y
	}
	if req.Action == "scroll" {
		// Scrolling needs a cursor position, but the desktop cloud tools may
		// leave it out, meaning "wherever the pointer currently is".
		if req.X != nil && req.Y != nil && *req.X >= 0 && *req.Y >= 0 {
			args["x"], args["y"] = *req.X, *req.Y
		}
	}
	switch req.Action {
	case "click":
		if req.Button == "" {
			req.Button = "left"
		}
		if !slices.Contains([]string{"left", "middle", "right"}, req.Button) {
			return command{}, invalid("Invalid mouse button")
		}
		args["button"] = req.Button
		if req.Double && req.Count == 0 {
			req.Count = 2
		}
		if req.Count < 0 || req.Count > 3 {
			return command{}, invalid("Invalid click count")
		}
		if req.Count > 1 {
			args["count"] = req.Count
		}
	case "scroll":
		if !slices.Contains([]string{"up", "down", "left", "right"}, req.Direction) || req.Amount < 0 {
			return command{}, invalid("Invalid scroll direction or amount")
		}
		args["direction"] = req.Direction
		if req.Amount != 0 {
			args["amount"] = req.Amount
		}
	case "type", "type_text":
		if req.Text == "" {
			return command{}, invalid("Expected text")
		}
		tool = "type_text"
		args["text"], args["literal"] = req.Text, true
	case "key", "press_key":
		keys := req.Keys
		if req.Key != "" {
			// press_key spells one key plus modifiers instead of a keys array;
			// the driver combines both into its own press or hotkey call.
			keys = append(append([]string{}, req.Modifiers...), req.Key)
		}
		if len(keys) == 0 || slices.Contains(keys, "") {
			return command{}, invalid("Expected keys")
		}
		if len(keys) == 1 {
			tool = "press_key"
			args["key"] = keys[0]
		} else {
			tool = "hotkey"
			args["keys"] = keys
		}
	}
	body, err := json.Marshal(args)
	if err != nil {
		return command{}, err
	}
	return command{
		args: []string{"cua-driver", "call", "--socket", driverSocket, tool}, stdin: bytes.NewReader(body),
		env: []string{"HOME=/config", "DISPLAY=:1", "XAUTHORITY=/config/.XDG/Xauthority"}, stdoutLimit: 8 << 20,
	}, nil
}

func (a *agent) screen(r *http.Request, w http.ResponseWriter) (any, error) {
	var req screenRequest
	if err := decode(w, r, &req); err != nil {
		return nil, err
	}
	if req.ID <= 0 {
		return nil, invalid("Expected a positive instance_id")
	}
	cmd, err := req.driverCall()
	if err != nil {
		return nil, err
	}
	unlock, err := a.screens.lock(r.Context(), req.ID)
	if err != nil {
		return nil, err
	}
	defer unlock()
	res, err := a.engine.execute(r.Context(), req.ID, cmd)
	if err != nil {
		return nil, err
	}
	var reply struct {
		Error      bool    `json:"isError"`
		Summary    string  `json:"summary"`
		Image      string  `json:"screenshot_png_b64"`
		FrameScale float64 `json:"frame_scale"`
	}
	if res.exit != 0 || res.stdoutTruncated || json.Unmarshal(res.stdout, &reply) != nil || reply.Error {
		return nil, &failure{502, "DRIVER_ERROR", "Desktop action failed"}
	}
	if req.Action != "screenshot" {
		return map[string]any{"action": req.Action, "message": reply.Summary, "output": json.RawMessage(res.stdout)}, nil
	}
	image, err := png.DecodeConfig(base64.NewDecoder(base64.StdEncoding.Strict(), strings.NewReader(reply.Image)))
	if err != nil || max(image.Width, image.Height) > 1024 {
		return nil, &failure{502, "INVALID_CAPTURE", "Invalid desktop screenshot"}
	}
	if reply.FrameScale <= 0 {
		reply.FrameScale = 1
	}
	return map[string]any{"action": req.Action, "image_base64": reply.Image, "width": image.Width, "height": image.Height, "scale": reply.FrameScale}, nil
}
