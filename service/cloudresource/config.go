// Package cloudresource runs the website side of cloud resources: it talks to
// the node agent, drives the instance lifecycle workers, and owns the
// provisioning rules that sit above the order transactions in model.
package cloudresource

import (
	"os"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

// Config holds the node agent connection settings. The node secret lives only
// in environment variables on the website and the agent; it never reaches the
// database or any API response.
type Config struct {
	NodeUrl    string
	NodeSecret string
	SiteId     string
	// DesktopBaseUrl is the public origin the browser reaches /cloud-desktop
	// on. Empty means the website's ServerAddress setting is used.
	DesktopBaseUrl string
}

// LoadConfigFromEnv reads CLOUD_NODE_URL, CLOUD_NODE_SECRET and CLOUD_SITE_ID.
func LoadConfigFromEnv() Config {
	siteId := strings.TrimSpace(os.Getenv("CLOUD_SITE_ID"))
	if siteId == "" {
		siteId = "codeguys"
	}
	return Config{
		NodeUrl:        strings.TrimRight(strings.TrimSpace(os.Getenv("CLOUD_NODE_URL")), "/"),
		NodeSecret:     strings.TrimSpace(os.Getenv("CLOUD_NODE_SECRET")),
		SiteId:         siteId,
		DesktopBaseUrl: strings.TrimRight(strings.TrimSpace(os.Getenv("CLOUD_DESKTOP_BASE_URL")), "/"),
	}
}

// Configured reports whether the node agent connection is usable. The secret
// is the only setting every node call needs: each node's URL lives in the
// cloud_nodes table, and CLOUD_NODE_URL only records the default node address
// for operators. Cloud workers stay idle and node calls fail with a clear
// error when the secret is missing.
func (config Config) Configured() bool {
	return config.NodeSecret != ""
}

var activeConfig Config

// SetConfig installs the runtime configuration loaded at startup.
func SetConfig(config Config) {
	activeConfig = config
}

// ActiveConfig returns the installed configuration.
func ActiveConfig() Config {
	return activeConfig
}

// logCloud writes one server log line for a background cloud failure.
func logCloud(message string, err error) {
	if err == nil {
		common.SysError(common.LogText("cloud resource: %s", message))
		return
	}
	common.SysError(common.LogText("cloud resource: %s: %s", message, err.Error()))
}
