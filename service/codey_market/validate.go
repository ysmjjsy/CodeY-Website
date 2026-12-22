package codey_market

import (
	"bytes"
	"io"
	"regexp"
	"strings"
	"unicode/utf8"

	"gopkg.in/yaml.v3"
)

// Payload validation entry points. Validation is deterministic and offline:
// it never executes package code, resolves hosts, or contacts the network.
// The desktop parser is the final authority at install time; the gateway's
// job is to reject structurally invalid or dangerous uploads and to extract
// the identity facts the catalog repeats.

var (
	skillNamePattern  = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$`)
	pluginIdPattern   = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{1,127}$`)
	semverLooseCheck  = regexp.MustCompile(`^[0-9]+\.[0-9]+\.[0-9]+$`)
	mcpNamePattern    = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9 ._-]{0,127}$`)
	headerNamePattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9-]{0,127}$`)
	secretNamePattern = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_.-]{0,127}$`)
)

const skillDocCapBytes = 1 << 20
const packageJSONCapBytes = 1 << 20

// validSkillName mirrors the desktop valid_skill_name rule plus portable
// filename constraints: ASCII letters, digits, dot, underscore, dash; never
// starts with a dot; no separators; no Windows-reserved device names.
func validSkillName(name string) bool {
	if !skillNamePattern.MatchString(name) {
		return false
	}
	if strings.HasPrefix(name, ".") || strings.HasSuffix(name, ".") {
		return false
	}
	upper := strings.ToUpper(name)
	for _, reserved := range []string{"CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9"} {
		if upper == reserved {
			return false
		}
	}
	return true
}

func payloadLimitForKind(kind string) int64 {
	switch kind {
	case "skill":
		return LimitSkillBytes
	case "plugin":
		return LimitPluginBytes
	case "mcp":
		return LimitMCPBytes
	}
	return 0
}

// ValidatePayload is the kind-dispatched entry point. ra reads the exact
// upload bytes; size is their measured length. The report carries the
// payload facts that end up in the manifest under extracted.
func ValidatePayload(kind string, ra io.ReaderAt, size int64) *ValidationReport {
	report := newValidationReport()
	limit := payloadLimitForKind(kind)
	if limit == 0 {
		report.addError("unknown-kind", "kind", "unsupported extension kind", "")
		return report
	}
	if size <= 0 {
		report.addError("empty-payload", "file", "payload is empty", "")
		return report
	}
	if size > limit {
		report.addError("payload-too-large", "file", "payload exceeds the size limit for its kind", "")
		return report
	}
	switch kind {
	case "skill":
		validateSkillZip(ra, size, report)
	case "plugin":
		validatePluginTGZ(ra, size, report)
	case "mcp":
		validateMCPTemplate(ra, size, report)
	}
	return report
}

// validateSkillZip applies the skill-zip rules: a single skill root with a
// readable UTF-8 SKILL.md, either at the archive root or inside exactly one
// wrapper directory.
func validateSkillZip(ra io.ReaderAt, size int64, report *ValidationReport) {
	scan, err := scanZip(ra, size, report)
	if err != nil {
		return
	}
	wrapper, mixed := topLevelShape(scan)
	if mixed {
		report.addError("ambiguous-root", "archive", "archive must hold files at the root or inside exactly one wrapper directory", "")
		return
	}
	skillDocPath := "SKILL.md"
	if wrapper != "" {
		skillDocPath = wrapper + "/SKILL.md"
	}
	found := false
	for _, entry := range scan.entries {
		if entry.IsDir {
			continue
		}
		if entry.Path == skillDocPath {
			found = true
		} else if strings.HasSuffix(strings.ToLower(entry.Path), "/skill.md") {
			report.addError("ambiguous-root", "archive", "only one skill root is allowed", entry.Path)
			return
		}
	}
	if !found {
		report.addError("missing-skill-doc", "archive", "archive must contain a readable SKILL.md at the skill root", skillDocPath)
		return
	}
	data, err := readZipMember(ra, size, skillDocPath, skillDocCapBytes)
	if err != nil {
		report.addError("unreadable-skill-doc", "archive", "SKILL.md cannot be read within the size cap", skillDocPath)
		return
	}
	if !utf8.Valid(data) {
		report.addError("invalid-encoding", "SKILL.md", "SKILL.md must be UTF-8 text", skillDocPath)
		return
	}
	if bytes.ContainsRune(data, 0) {
		report.addError("invalid-encoding", "SKILL.md", "SKILL.md must not contain NUL bytes", skillDocPath)
		return
	}
	frontmatterName := skillFrontmatterName(data)
	skillName := frontmatterName
	if wrapper != "" {
		if frontmatterName != "" && frontmatterName != wrapper {
			report.addError("skill-name-mismatch", "SKILL.md", "the name in SKILL.md must match the wrapper directory", skillDocPath)
		}
		skillName = wrapper
	}
	if skillName == "" {
		report.addError("missing-skill-name", "SKILL.md", "skill name cannot be derived: use one wrapper directory or a name in the SKILL.md frontmatter", skillDocPath)
		return
	}
	if !validSkillName(skillName) {
		report.addError("invalid-skill-name", "skillName", "skill name must be ASCII letters, digits, dot, underscore or dash, not start with a dot, and stay portable across filesystems", skillDocPath)
		return
	}
	report.Extracted["skillName"] = skillName
	if utf8.RuneCount(data) > 0 {
		report.Extracted["skillDocBytes"] = len(data)
	}
}

// skillFrontmatterName extracts the name field of a YAML frontmatter block.
// Missing or malformed frontmatter is not an error by itself; the wrapper
// directory can still name the skill.
func skillFrontmatterName(data []byte) string {
	text := string(data)
	if !strings.HasPrefix(text, "---") {
		return ""
	}
	lines := strings.Split(text, "\n")
	if len(lines) < 2 || strings.TrimSpace(lines[0]) != "---" {
		return ""
	}
	end := -1
	for i := 1; i < len(lines) && i < 200; i++ {
		if strings.TrimSpace(lines[i]) == "---" {
			end = i
			break
		}
	}
	if end < 0 {
		return ""
	}
	var parsed struct {
		Name string `yaml:"name"`
	}
	if err := yaml.Unmarshal([]byte(strings.Join(lines[1:end], "\n")), &parsed); err != nil {
		return ""
	}
	return strings.TrimSpace(parsed.Name)
}
