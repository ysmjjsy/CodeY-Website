package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

const desktopLifetime = 12 * time.Hour

func sign(secret, payload string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return hex.EncodeToString(mac.Sum(nil))
}

func desktopPassword(secret string, id int64) string {
	return sign(secret, "desktop-password:"+strconv.FormatInt(id, 10))[:24]
}

// The website sends ?ticket=<id>|<user>|<exp>|<nonce>&sig=<hex MAC>.
// Replay protection intentionally covers only this agent process's lifetime.
type ticketStore struct {
	mu   sync.Mutex
	used map[string]int64
}

func (s *ticketStore) consume(secret, id, payload, signature string, now int64) bool {
	if !hmac.Equal([]byte(sign(secret, payload)), []byte(signature)) {
		return false
	}
	fields := strings.Split(payload, "|")
	if len(fields) != 4 || fields[0] != id || fields[3] == "" {
		return false
	}
	uid, err := strconv.ParseInt(fields[1], 10, 64)
	if err != nil || uid <= 0 {
		return false
	}
	exp, err := strconv.ParseInt(fields[2], 10, 64)
	if err != nil || exp <= now || exp > now+60 {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.used == nil {
		s.used = make(map[string]int64)
	}
	for nonce, expiry := range s.used {
		if expiry <= now {
			delete(s.used, nonce)
		}
	}
	if _, found := s.used[fields[3]]; found {
		return false
	}
	s.used[fields[3]] = exp
	return true
}

func desktopCookie(secret, id string, now time.Time) *http.Cookie {
	expires := now.Add(desktopLifetime)
	payload := id + "|" + strconv.FormatInt(expires.Unix(), 10)
	return &http.Cookie{
		Name: "cg_desktop_" + id, Path: "/cloud-desktop/" + id + "/",
		Value: payload + "." + sign(secret, payload), Secure: true, HttpOnly: true,
		SameSite: http.SameSiteLaxMode, Expires: expires, MaxAge: int(desktopLifetime.Seconds()),
	}
}

func validCookie(secret, id, value string, now int64) bool {
	payload, signature, ok := strings.Cut(value, ".")
	if !ok || !hmac.Equal([]byte(sign(secret, payload)), []byte(signature)) {
		return false
	}
	instance, expiry, ok := strings.Cut(payload, "|")
	exp, err := strconv.ParseInt(expiry, 10, 64)
	return ok && instance == id && err == nil && exp > now && exp <= now+int64(desktopLifetime.Seconds())
}

var desktopTransport = &http.Transport{
	ResponseHeaderTimeout: 30 * time.Second,
	IdleConnTimeout:       90 * time.Second,
}

func desktopProxy(secret string, id int64, prefix string) *httputil.ReverseProxy {
	return &httputil.ReverseProxy{
		Transport: desktopTransport,
		Rewrite: func(p *httputil.ProxyRequest) {
			out := p.Out
			out.URL.Path = strings.TrimPrefix(out.URL.Path, prefix)
			out.URL.RawPath = strings.TrimPrefix(out.URL.RawPath, prefix)
			out.URL.Scheme, out.URL.Host = "http", containerName(id)+":3000"
			out.Host = out.URL.Host
			out.Header.Del("Cookie")
			out.Header.Del("Authorization")
			out.Header.Del("Referer")
			out.SetBasicAuth("abc", desktopPassword(secret, id))
		},
		ModifyResponse: func(resp *http.Response) error {
			resp.Header.Del("Set-Cookie")
			resp.Header.Del("WWW-Authenticate")
			return nil
		},
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, _ error) {
			respond(w, nil, &failure{502, "DESKTOP_UNAVAILABLE", "Desktop unavailable"})
		},
	}
}

func (a *agent) desktop(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	n, err := strconv.ParseInt(id, 10, 64)
	prefix := "/cloud-desktop/" + id
	if err != nil || n <= 0 || strconv.FormatInt(n, 10) != id || !strings.HasPrefix(r.URL.EscapedPath(), prefix+"/") {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Cache-Control", "no-store")
	deny := func() {
		log.Printf("Desktop authentication denied for instance %d from %q", n, r.RemoteAddr)
		respond(w, nil, &failure{401, "UNAUTHORIZED", "Desktop authentication required"})
	}
	// Caddy terminates TLS and preserves the public Host. Check the browser
	// origin on WebSocket upgrades as well as cookie-authenticated mutations.
	origin := r.Header.Get("Origin")
	if origin != "" || r.Header.Get("Upgrade") != "" || (r.Method != http.MethodGet && r.Method != http.MethodHead) {
		if !strings.EqualFold(origin, "https://"+r.Host) {
			deny()
			return
		}
	}
	now := time.Now()
	query, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		deny()
		return
	}
	if query.Has("ticket") || query.Has("sig") {
		if r.Method != http.MethodGet || len(query["ticket"]) != 1 || len(query["sig"]) != 1 ||
			!a.tickets.consume(a.secret, id, query.Get("ticket"), query.Get("sig"), now.Unix()) {
			deny()
			return
		}
		http.SetCookie(w, desktopCookie(a.secret, id, now))
		query.Del("ticket")
		query.Del("sig")
		clean := &url.URL{Path: r.URL.Path, RawPath: r.URL.RawPath, RawQuery: query.Encode()}
		w.Header().Set("Location", clean.RequestURI())
		w.WriteHeader(http.StatusFound)
		return
	}
	cookie, err := r.Cookie("cg_desktop_" + id)
	if err != nil || !validCookie(a.secret, id, cookie.Value, now.Unix()) {
		deny()
		return
	}
	desktopProxy(a.secret, n, prefix).ServeHTTP(w, r)
}
