package codey_market

import (
	"io"
	"net/netip"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/tidwall/gjson"
)

// mcp-json validation. Templates describe a remote HTTPS service and the
// names of credentials the user will supply locally; they never carry real
// credential values, commands, or environment overrides. The strict key
// allowlist is the first defense: any unexpected field is rejected, so
// credential-shaped content has nowhere to hide. Validation is offline: it
// never resolves or contacts the declared URL.

var mcpAllowedKeys = map[string]bool{
	"name":        true,
	"transport":   true,
	"url":         true,
	"authMethod":  true,
	"headerNames": true,
	"secretNames": true,
}

type mcpTemplate struct {
	Name        string   `json:"name"`
	Transport   string   `json:"transport"`
	URL         string   `json:"url"`
	AuthMethod  string   `json:"authMethod"`
	HeaderNames []string `json:"headerNames"`
	SecretNames []string `json:"secretNames"`
}

func validateMCPTemplate(ra io.ReaderAt, size int64, report *ValidationReport) {
	data := make([]byte, size)
	if _, err := ra.ReadAt(data, 0); err != nil {
		report.addError("archive-unreadable", "file", "template bytes cannot be read", "")
		return
	}
	var parsed mcpTemplate
	if !utf8.Valid(data) || common.Unmarshal(data, &parsed) != nil {
		report.addError("invalid-json", "file", "template is not valid JSON", "")
		return
	}
	// The original bytes are distributed. Inspect every key, including keys
	// shadowed by a later value that ordinary JSON decoding would discard.
	seen := map[string]bool{}
	gjson.ParseBytes(data).ForEach(func(k, _ gjson.Result) bool {
		key := k.String()
		if !mcpAllowedKeys[key] || seen[key] {
			report.addError("unexpected-field", "mcpTemplate", "unknown or repeated template field", "")
			return false
		}
		seen[key] = true
		return true
	})
	validateMCPName(parsed.Name, report)
	if parsed.Transport != "http" {
		report.addError("invalid-transport", "transport", "transport must be \"http\"; stdio is configured locally in v1", "")
	}
	validateMCPURL(parsed.URL, report)
	if parsed.AuthMethod != "oauth" && parsed.AuthMethod != "header" {
		report.addError("invalid-auth-method", "authMethod", "authMethod must be oauth or header", "")
	}
	validateMCPNames("headerNames", parsed.HeaderNames, headerNamePattern, report)
	validateMCPNames("secretNames", parsed.SecretNames, secretNamePattern, report)
	if report.Valid {
		report.Extracted["name"] = parsed.Name
		report.Extracted["transport"] = parsed.Transport
		report.Extracted["url"] = parsed.URL
		report.Extracted["authMethod"] = parsed.AuthMethod
		if len(parsed.HeaderNames) > 0 {
			report.Extracted["headerNames"] = parsed.HeaderNames
		}
		if len(parsed.SecretNames) > 0 {
			report.Extracted["secretNames"] = parsed.SecretNames
		}
	}
}

func validateMCPName(name string, report *ValidationReport) {
	if !mcpNamePattern.MatchString(name) {
		report.addError("invalid-name", "name", "name must be 1-128 characters of ASCII letters, digits, space, dot, underscore or dash", "")
	}
}

func validateMCPURL(rawURL string, report *ValidationReport) {
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed == nil {
		report.addError("invalid-url", "url", "url cannot be parsed", "")
		return
	}
	if !strings.HasPrefix(rawURL, "https://") || parsed.Scheme != "https" {
		report.addError("insecure-url", "url", "url must use https", "")
		return
	}
	if parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || parsed.ForceQuery {
		report.addError("credential-in-url", "url", "url must not embed credentials", "")
		return
	}
	host := parsed.Hostname()
	if host == "" {
		report.addError("invalid-url", "url", "url must name a host", "")
		return
	}
	// Internal addresses are a business decision, not a hard rule: an
	// operator-published template often points at a service inside the
	// company network. The catalog only carries the URL as data; the desktop
	// decides at connect time, so a warning is enough here.
	if isDisallowedMCPHost(host) {
		report.addWarning("internal-url", "url", "url points at a loopback, private, or internal address; users outside that network cannot reach it", "")
	}
	if len(rawURL) > 1024 {
		report.addError("url-too-long", "url", "url must not exceed 1024 characters", "")
	}
}

var numericHost = regexp.MustCompile(`^(0x[0-9a-f]+|[0-9]+)(\.(0x[0-9a-f]+|[0-9]+))*$`)

func isDisallowedMCPHost(host string) bool {
	lower := strings.ToLower(strings.TrimSuffix(host, "."))
	if lower == "localhost" || strings.HasSuffix(lower, ".localhost") {
		return true
	}
	if strings.HasSuffix(lower, ".local") || strings.HasSuffix(lower, ".internal") || lower == "local" || lower == "internal" {
		return true
	}
	if strings.HasSuffix(lower, ".lan") || strings.HasSuffix(lower, ".home") || strings.HasSuffix(lower, ".corp") {
		return true
	}
	if strings.HasSuffix(lower, ".arpa") {
		return true
	}
	if addr, err := netip.ParseAddr(lower); err == nil {
		addr = addr.Unmap()
		return addr.Zone() != "" || !addr.IsGlobalUnicast() || addr.IsPrivate() || netip.MustParsePrefix("100.64.0.0/10").Contains(addr) || netip.MustParsePrefix("fec0::/10").Contains(addr)
	}
	return strings.ContainsAny(lower, ":%") || numericHost.MatchString(lower) || !strings.Contains(lower, ".") || strings.HasSuffix(lower, ".")
}

func validateMCPNames(field string, values []string, pattern interface{ MatchString(string) bool }, report *ValidationReport) {
	if len(values) > 64 {
		report.addError("too-many-names", field, "too many references", "")
		return
	}
	seen := map[string]bool{}
	for _, value := range values {
		if !pattern.MatchString(value) {
			report.addError("invalid-"+field, field, "entries must be plain reference names (letters, digits, underscore, dash, dot); values are never accepted", "")
			continue
		}
		if seen[strings.ToUpper(value)] {
			report.addError("duplicate-"+field, field, "entries must not repeat", "")
			continue
		}
		seen[strings.ToUpper(value)] = true
	}
}
