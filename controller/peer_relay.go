package controller

import (
	"bytes"
	"net/http"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

// The peer relay hub (ADR-0018) is a forward-only rendezvous for the devices
// of one account. It validates routing metadata and nothing else: envelope
// payloads are opaque JSON values copied byte-for-byte from the inbound frame
// into the outbound one, never parsed, never persisted, and never logged.
// Delivery is live only — a frame for a device that is not connected right
// now is refused with an offline status, not queued.
//
// Wire contract (text frames, JSON):
//
//	client → hub: {"type":"send","id":"<relay id>","to":"<device id>","envelope":<any JSON>}
//	hub → client: {"type":"frame","from":"<sender device id>","envelope":<same JSON value>}
//	hub → client: {"type":"status","id":"<relay id>","status":"delivered|offline|unknown-recipient|invalid"}
//
// The sender identity is the authenticated connection's device id, never the
// wire: a send frame carrying a "from" field is answered invalid. A frame
// without a usable relay id cannot be correlated to a status, so it is a
// contract violation that closes the connection, as is a frame that is not
// valid JSON or not a text message.

const (
	// peerRelayMaxFrameBytes bounds one inbound websocket message. The relay
	// carries signed control envelopes, not bulk data, so a megabyte is
	// generous headroom rather than a protocol target.
	peerRelayMaxFrameBytes = 1 << 20
	// peerRelayMaxConnectionsPerAccount caps live connections of one account.
	// Devices come and go together, so the cap counts connections, not
	// distinct devices.
	peerRelayMaxConnectionsPerAccount = 16
	// peerRelayOutboundQueue bounds one connection's unsent outbound frames.
	// A recipient that falls this far behind is dead weight: the hub drops
	// the connection instead of buffering without limit.
	peerRelayOutboundQueue = 32
	// peerRelayWriteDeadline bounds one websocket write.
	peerRelayWriteDeadline = 10 * time.Second
	// peerRelayPongWait is how long a connection may go without a pong before
	// it is reaped as a dead peer.
	peerRelayPongWait = 90 * time.Second
	// peerRelayPingPeriod must stay below peerRelayPongWait.
	peerRelayPingPeriod = 45 * time.Second
	// peerRelayMaxRelayIdBytes bounds the client-supplied correlation id. It
	// is echoed back verbatim and never interpreted.
	peerRelayMaxRelayIdBytes = 64

	// peerRelayConnSendRate and peerRelayConnSendBurst bound one connection's
	// inbound frames per second; peerRelayAccountSendRate and
	// peerRelayAccountSendBurst bound the whole account.
	peerRelayConnSendRate     = 32.0
	peerRelayConnSendBurst    = 64.0
	peerRelayAccountSendRate  = 128.0
	peerRelayAccountSendBurst = 256.0
)

// The closed set of delivery answers. A status is terminal: the hub never
// retries a frame after answering.
const (
	peerRelayStatusDelivered        = "delivered"
	peerRelayStatusOffline          = "offline"
	peerRelayStatusUnknownRecipient = "unknown-recipient"
	peerRelayStatusInvalid          = "invalid"
)

var peerRelayCloseNormal = websocket.FormatCloseMessage(websocket.CloseGoingAway, "closing")

// peerRelayBucket is a lazily refilled token bucket.
type peerRelayBucket struct {
	tokens     float64
	lastRefill time.Time
}

func (bucket *peerRelayBucket) refill(rate, burst float64, now time.Time) {
	elapsed := now.Sub(bucket.lastRefill).Seconds()
	if elapsed > 0 {
		bucket.tokens = min(burst, bucket.tokens+elapsed*rate)
	}
	bucket.lastRefill = now
}

func (bucket *peerRelayBucket) allow(rate, burst float64, now time.Time) bool {
	bucket.refill(rate, burst, now)
	if bucket.tokens < 1 {
		return false
	}
	bucket.tokens--
	return true
}

type peerRelayAccountState struct {
	count  int
	bucket peerRelayBucket
}

// peerRelayConn is one upgraded device connection. Socket writes happen only
// in writeLoop and in the close-frame paths, all under connMu; the hub itself
// never writes frame content to the socket.
type peerRelayConn struct {
	userId   int
	deviceId string
	ws       *websocket.Conn
	// framePrefix is the fixed opening of every frame this connection
	// forwards: the envelope bytes are spliced in verbatim.
	framePrefix  []byte
	send         chan []byte
	done         chan struct{}
	closeOnce    sync.Once
	terminated   atomic.Bool
	connMu       sync.Mutex
	closeWritten bool
	bucket       peerRelayBucket
	hub          *peerRelayHub
}

// terminate shuts the connection down through its write loop, which owns the
// final socket close; the read loop unblocks when the socket dies.
func (conn *peerRelayConn) terminate() {
	conn.closeOnce.Do(func() {
		conn.terminated.Store(true)
		close(conn.done)
	})
}

// writeCloseFrameLocked sends the connection's single close frame. Callers
// must hold connMu. Only the first close frame reaches the peer; later paths
// (violation close versus shutdown close) whichever came first is the answer.
func (conn *peerRelayConn) writeCloseFrameLocked(closeMessage []byte) {
	if conn.closeWritten {
		return
	}
	conn.closeWritten = true
	_ = conn.ws.SetWriteDeadline(time.Now().Add(peerRelayWriteDeadline))
	_ = conn.ws.WriteMessage(websocket.CloseMessage, closeMessage)
}

// peerRelayHub indexes live connections by account and device. Registration
// and lookup are in-memory only; the hub owns no durable state. The inflight
// counter tracks upgraded handlers so the process (and tests) can tell when
// no relay connection is still being served.
type peerRelayHub struct {
	mu       sync.Mutex
	byDevice map[int]map[string]*peerRelayConn
	accounts map[int]*peerRelayAccountState
	inflight atomic.Int64
}

func newPeerRelayHub() *peerRelayHub {
	return &peerRelayHub{
		byDevice: make(map[int]map[string]*peerRelayConn),
		accounts: make(map[int]*peerRelayAccountState),
	}
}

// peerRelay is the process-wide hub the endpoint serves.
var peerRelay = newPeerRelayHub()

// hasCapacity reports whether the account may open one more connection. The
// same check runs again inside register under the lock; this pre-upgrade
// probe exists so the common refusal is an HTTP answer instead of an upgrade
// immediately followed by a close.
func (hub *peerRelayHub) hasCapacity(userId int) bool {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.accounts[userId]
	return state == nil || state.count < peerRelayMaxConnectionsPerAccount
}

// register attaches the connection. A device may have exactly one live
// connection: a newer registration replaces the older one, which the caller
// terminates after the lock is released. The boolean reports the per-account
// capacity check.
func (hub *peerRelayHub) register(conn *peerRelayConn) (*peerRelayConn, bool) {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.accounts[conn.userId]
	if state == nil {
		state = &peerRelayAccountState{}
		state.bucket = peerRelayBucket{tokens: peerRelayAccountSendBurst, lastRefill: time.Now()}
		hub.accounts[conn.userId] = state
	}
	if state.count >= peerRelayMaxConnectionsPerAccount {
		return nil, false
	}
	devices := hub.byDevice[conn.userId]
	if devices == nil {
		devices = make(map[string]*peerRelayConn)
		hub.byDevice[conn.userId] = devices
	}
	replaced := devices[conn.deviceId]
	devices[conn.deviceId] = conn
	state.count++
	return replaced, true
}

func (hub *peerRelayHub) unregister(conn *peerRelayConn) {
	hub.mu.Lock()
	defer hub.mu.Unlock()
	// Every connection that reaches its read loop was admitted once, so the
	// account count comes down exactly once per connection. A replaced
	// connection no longer owns its device slot and must not evict the newer
	// registration.
	if state := hub.accounts[conn.userId]; state != nil {
		state.count--
		if state.count <= 0 {
			delete(hub.accounts, conn.userId)
		}
	}
	devices := hub.byDevice[conn.userId]
	if devices != nil && devices[conn.deviceId] == conn {
		delete(devices, conn.deviceId)
		if len(devices) == 0 {
			delete(hub.byDevice, conn.userId)
		}
	}
}

// forward hands the frame to the recipient connection's write queue. A full
// queue means the recipient is not keeping up: the connection is terminated
// rather than buffered, and the frame is reported as not delivered.
func (hub *peerRelayHub) forward(userId int, recipientDeviceId string, frame []byte) bool {
	hub.mu.Lock()
	target := hub.byDevice[userId][recipientDeviceId]
	hub.mu.Unlock()
	if target == nil || target.terminated.Load() {
		return false
	}
	select {
	case target.send <- frame:
		return true
	default:
		target.terminate()
		return false
	}
}

// allowSend applies the per-connection and per-account frame limits.
func (hub *peerRelayHub) allowSend(conn *peerRelayConn, now time.Time) bool {
	if !conn.bucket.allow(peerRelayConnSendRate, peerRelayConnSendBurst, now) {
		return false
	}
	hub.mu.Lock()
	defer hub.mu.Unlock()
	state := hub.accounts[conn.userId]
	if state == nil {
		return false
	}
	return state.bucket.allow(peerRelayAccountSendRate, peerRelayAccountSendBurst, now)
}

// peerRelayUpgrader uses the gorilla default origin policy: requests without
// an Origin header (the native desktop and phone clients) pass, and a browser
// origin must match the host. Dashboard authentication is a bearer token in
// the Authorization header, so browsers never authenticate implicitly and
// cross-site WebSocket hijacking has no credential to ride on.
var peerRelayUpgrader = websocket.Upgrader{
	ReadBufferSize:  4096,
	WriteBufferSize: 4096,
}

// peerRelaySendFrame is the strict shape of a client send frame. The From
// field exists only so its presence can be refused: the sender identity comes
// from the authenticated connection, never from the wire. Unknown extra
// fields are ignored so newer clients keep working.
type peerRelaySendFrame struct {
	Type     string            `json:"type"`
	Id       string            `json:"id"`
	To       string            `json:"to"`
	Envelope common.RawMessage `json:"envelope"`
	From     string            `json:"from"`
}

// peerRelayPushHintFrame is the strict shape of a push hint. It carries no
// relay id because nothing answers it: the hint is advisory, its reader is
// the server itself, and §8 makes every refusal silent. The count is the
// number of new items in the batch, never the content of one.
type peerRelayPushHintFrame struct {
	Type     string `json:"type"`
	To       string `json:"to"`
	Category string `json:"category"`
	Count    int    `json:"count"`
}

// PeerRelayWebSocket upgrades one authenticated device's connection into the
// live relay. The device id must be registered to the same account; nothing
// else about the device is trusted here.
func PeerRelayWebSocket(c *gin.Context) {
	userId := c.GetInt("id")
	deviceId := c.Query("device_id")
	registered := false
	if validPeerDeviceIdShape(deviceId) {
		var err error
		registered, err = model.IsPeerDeviceRegistered(userId, deviceId)
		if err != nil {
			peerApiError(c, err)
			return
		}
	}
	if !registered {
		// An unregistered id and a malformed one share one refusal: the id
		// space is self-certifying, so a device either holds its key or does
		// not, and the answer does not enumerate registrations. The status is
		// a real error rather than the peer endpoints' legacy HTTP-200 shape:
		// a websocket client only sees this response when the upgrade fails,
		// and websocket libraries surface non-2xx answers with their bodies —
		// a 200 here would be indistinguishable from a broken upgrade.
		peerApiErrorStatus(c, http.StatusBadRequest, model.ErrPeerDeviceInvalid)
		return
	}
	if !peerRelay.hasCapacity(userId) {
		peerApiErrorStatus(c, http.StatusBadRequest, model.ErrPeerRequestInvalid)
		return
	}
	ws, err := peerRelayUpgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		return
	}
	peerRelay.inflight.Add(1)
	defer peerRelay.inflight.Add(-1)
	now := time.Now()
	conn := &peerRelayConn{
		userId:      userId,
		deviceId:    deviceId,
		ws:          ws,
		framePrefix: []byte(`{"type":"frame","from":` + strconv.Quote(deviceId) + `,"envelope":`),
		send:        make(chan []byte, peerRelayOutboundQueue),
		done:        make(chan struct{}),
		bucket:      peerRelayBucket{tokens: peerRelayConnSendBurst, lastRefill: now},
		hub:         peerRelay,
	}
	replaced, admitted := conn.hub.register(conn)
	if replaced != nil {
		replaced.terminate()
	}
	if !admitted {
		// A concurrent batch of connections passed the pre-upgrade probe
		// together; this one lost the race under the lock.
		conn.writeCloseAndShutdown(peerRelayCloseNormal)
		return
	}
	if service.PeerPushEnabled() {
		// The capabilities frame is the connection's first outbound frame:
		// the desktop sends push hints only when it declares push:true, and
		// the declaration resets with every connection, so a redeploy that
		// drops the configuration stops the hints on the very next dial.
		// When push is not configured nothing is sent at all — a missing
		// frame means the same as a missing key, and the quieter wire wins.
		conn.send <- []byte(`{"type":"capabilities","push":true}`)
	}
	go conn.writeLoop()
	conn.readLoop()
}

// writeCloseAndShutdown answers a connection that is refused after the
// upgrade: one close frame, then the socket.
func (conn *peerRelayConn) writeCloseAndShutdown(closeMessage []byte) {
	conn.connMu.Lock()
	conn.writeCloseFrameLocked(closeMessage)
	conn.connMu.Unlock()
	_ = conn.ws.Close()
}

func (conn *peerRelayConn) writeLoop() {
	// The write loop owns the final socket close so shutdown ordering is
	// always: close frame best-effort first, socket second, read loop last.
	defer func() {
		conn.connMu.Lock()
		_ = conn.ws.Close()
		conn.connMu.Unlock()
	}()
	pinger := time.NewTicker(peerRelayPingPeriod)
	defer pinger.Stop()
	for {
		select {
		case <-conn.done:
			conn.connMu.Lock()
			conn.writeCloseFrameLocked(peerRelayCloseNormal)
			conn.connMu.Unlock()
			return
		case frame := <-conn.send:
			conn.connMu.Lock()
			_ = conn.ws.SetWriteDeadline(time.Now().Add(peerRelayWriteDeadline))
			err := conn.ws.WriteMessage(websocket.TextMessage, frame)
			conn.connMu.Unlock()
			if err != nil {
				conn.terminate()
				return
			}
		case <-pinger.C:
			conn.connMu.Lock()
			err := conn.ws.WriteControl(websocket.PingMessage, nil, time.Now().Add(peerRelayWriteDeadline))
			conn.connMu.Unlock()
			if err != nil {
				conn.terminate()
				return
			}
		}
	}
}

func (conn *peerRelayConn) readLoop() {
	defer func() {
		conn.hub.unregister(conn)
		conn.terminate()
	}()
	conn.ws.SetReadLimit(peerRelayMaxFrameBytes)
	_ = conn.ws.SetReadDeadline(time.Now().Add(peerRelayPongWait))
	conn.ws.SetPongHandler(func(string) error {
		return conn.ws.SetReadDeadline(time.Now().Add(peerRelayPongWait))
	})
	for {
		messageType, data, err := conn.ws.ReadMessage()
		if err != nil {
			return
		}
		if messageType != websocket.TextMessage {
			conn.closeWithViolation(websocket.CloseUnsupportedData, "relay frames are text")
			return
		}
		if !conn.handleSendFrame(data) {
			return
		}
	}
}

// closeWithViolation sends a close frame for a contract-breaking peer and
// ends the connection.
func (conn *peerRelayConn) closeWithViolation(code int, reason string) {
	conn.connMu.Lock()
	conn.writeCloseFrameLocked(websocket.FormatCloseMessage(code, reason))
	conn.connMu.Unlock()
	conn.terminate()
}

// handleSendFrame parses and routes one client frame. It returns false when
// the connection must end.
func (conn *peerRelayConn) handleSendFrame(data []byte) bool {
	var head struct {
		Type string `json:"type"`
	}
	if err := common.Unmarshal(data, &head); err != nil {
		// A frame that is not valid JSON has no trustworthy relay id, so no
		// status can answer it.
		conn.closeWithViolation(websocket.CloseInvalidFramePayloadData, "frame is not valid JSON")
		return false
	}
	if head.Type == "push-hint" {
		conn.routePushHint(data)
		return true
	}
	var frame peerRelaySendFrame
	if err := common.Unmarshal(data, &frame); err != nil {
		conn.closeWithViolation(websocket.CloseInvalidFramePayloadData, "frame is not valid JSON")
		return false
	}
	if frame.Id == "" || len(frame.Id) > peerRelayMaxRelayIdBytes {
		conn.closeWithViolation(websocket.ClosePolicyViolation, "relay id is missing or oversized")
		return false
	}
	conn.enqueueStatus(frame.Id, conn.routeSendFrame(&frame))
	return true
}

// routePushHint consumes one push-hint frame. Unlike a send, a hint is
// answered by nothing: §8 makes refusals silent, and the frame carries no
// relay id a status could echo even in principle. A malformed hint is dropped
// without costing the connection — the violation vocabulary was written for
// the envelope-carrying frames, and a hint too broken to read endangers
// nothing.
func (conn *peerRelayConn) routePushHint(data []byte) {
	var hint peerRelayPushHintFrame
	if err := common.Unmarshal(data, &hint); err != nil {
		return
	}
	if !validPeerDeviceIdShape(hint.To) ||
		!service.IsPeerPushCategory(hint.Category) ||
		hint.Count < 1 {
		return
	}
	registered, err := model.IsPeerDeviceRegistered(conn.userId, hint.To)
	if err != nil || !registered {
		return
	}
	if !conn.hub.allowSend(conn, time.Now()) {
		// Hints pay into the same frame budget as sends: an unlimited advisory
		// channel beside a limited forwarding one would be the limit's own
		// loophole. Over budget the hint is simply dropped.
		return
	}
	service.DispatchPeerPushHint(conn.userId, hint.To, hint.Category, hint.Count)
}

// routeSendFrame validates routing metadata and forwards the envelope,
// answering the terminal status. The envelope bytes are never inspected
// beyond presence: they are cloned verbatim into the recipient frame.
func (conn *peerRelayConn) routeSendFrame(frame *peerRelaySendFrame) string {
	trimmed := bytes.TrimSpace(frame.Envelope)
	if frame.Type != "send" ||
		frame.From != "" ||
		!validPeerDeviceIdShape(frame.To) ||
		len(trimmed) == 0 ||
		string(trimmed) == "null" {
		return peerRelayStatusInvalid
	}
	if !conn.hub.allowSend(conn, time.Now()) {
		// The closed status set has no rate-limit answer; invalid is the
		// refusal shape, and the client learns the real bound by backing off.
		return peerRelayStatusInvalid
	}
	registered, err := model.IsPeerDeviceRegistered(conn.userId, frame.To)
	if err != nil || !registered {
		return peerRelayStatusUnknownRecipient
	}
	envelope := bytes.Clone(frame.Envelope)
	outbound := make([]byte, 0, len(conn.framePrefix)+len(envelope)+1)
	outbound = append(outbound, conn.framePrefix...)
	outbound = append(outbound, envelope...)
	outbound = append(outbound, '}')
	if !conn.hub.forward(conn.userId, frame.To, outbound) {
		return peerRelayStatusOffline
	}
	return peerRelayStatusDelivered
}

// enqueueStatus answers the sender on its own write queue. The answer is
// best-effort: a sender that does not read is failing the contract the same
// way a flooded recipient does.
func (conn *peerRelayConn) enqueueStatus(relayId string, status string) {
	message := []byte(`{"type":"status","id":` + strconv.Quote(relayId) + `,"status":` + strconv.Quote(status) + `}`)
	select {
	case conn.send <- message:
	default:
		conn.terminate()
	}
}
