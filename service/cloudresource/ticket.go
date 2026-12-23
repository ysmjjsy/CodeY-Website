package cloudresource

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/url"
	"strings"
)

// DesktopTicketTTLSeconds is how long a desktop ticket stays valid. The ticket
// is signed on demand when the user clicks "open desktop", so 60 seconds is
// plenty for the browser to reach the node agent.
const DesktopTicketTTLSeconds = 60

// SignDesktopTicket signs the short-lived node ticket for one instance. The
// payload is "instance_id|user_id|exp|nonce" and the signature is the hex
// HMAC-SHA256 of the payload under the node secret. The nonce makes every
// ticket single-use in the node agent's memory; nothing here is stored.
func SignDesktopTicket(secret string, instanceId, userId int, now int64) (payload string, signature string, expiresAt int64, err error) {
	if secret == "" {
		return "", "", 0, fmt.Errorf("node secret is not configured")
	}
	nonceBytes := make([]byte, 16)
	if _, err := rand.Read(nonceBytes); err != nil {
		return "", "", 0, err
	}
	expiresAt = now + DesktopTicketTTLSeconds
	payload = fmt.Sprintf("%d|%d|%d|%s", instanceId, userId, expiresAt, hex.EncodeToString(nonceBytes))
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	return payload, hex.EncodeToString(mac.Sum(nil)), expiresAt, nil
}

// BuildDesktopUrl joins the public desktop base with the ticket path. The node
// agent validates the ticket, sets its session cookie and redirects to the
// clean URL.
func BuildDesktopUrl(baseUrl string, instanceId int, payload, signature string) string {
	base := strings.TrimRight(strings.TrimSpace(baseUrl), "/")
	query := url.Values{}
	query.Set("ticket", payload)
	query.Set("sig", signature)
	return fmt.Sprintf("%s/cloud-desktop/%d/?%s", base, instanceId, query.Encode())
}

// DesktopBaseUrl picks the public origin for desktop links: an explicit
// CLOUD_DESKTOP_BASE_URL wins, otherwise the website's ServerAddress setting.
func DesktopBaseUrl(config Config, serverAddress string) string {
	if config.DesktopBaseUrl != "" {
		return config.DesktopBaseUrl
	}
	return strings.TrimRight(strings.TrimSpace(serverAddress), "/")
}
