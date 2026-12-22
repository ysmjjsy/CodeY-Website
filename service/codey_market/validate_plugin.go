package codey_market

import (
	"io"
	"strconv"
	"strings"

	"github.com/QuantumNous/new-api/common"
)

// plugin-tgz validation. The archive must carry a built package (never
// sources that need npm install): a package.json with name, version, and
// codey.id, and every file the manifest declares must exist. Lifecycle
// scripts, bin entries, and native sidecars are business decisions for the
// publisher, so they surface as warnings rather than hard rejections.

type pluginPackageJSON struct {
	Name    string `json:"name"`
	Version string `json:"version"`
	Codey   struct {
		Id         string            `json:"id"`
		Host       string            `json:"host"`
		Client     string            `json:"client"`
		Skills     []pluginSkillDecl `json:"skills"`
		ApiVersion int               `json:"apiVersion"`
	} `json:"codey"`
	Scripts map[string]string `json:"scripts"`
	Bin     map[string]string `json:"bin"`
}

type pluginSkillDecl struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

var lifecycleScriptNames = []string{"preinstall", "install", "postinstall", "preuninstall", "uninstall", "postuninstall", "prepublish", "prepublishOnly", "publish", "postpublish", "preprepare", "prepare", "postprepare", "prepack", "postpack", "dependencies"}

func validatePluginTGZ(ra io.ReaderAt, size int64, report *ValidationReport) {
	scan, err := scanTGZ(ra, size, report)
	if err != nil {
		return
	}
	wrapper, mixed := topLevelShape(scan)
	if mixed {
		report.addError("ambiguous-root", "archive", "archive must hold files at the root or inside a single package/ directory", "")
		return
	}
	rootPrefix := ""
	if wrapper != "" {
		if wrapper != "package" {
			report.addError("wrapper-not-package", "archive", "a wrapper directory must be named package", "")
			return
		}
		rootPrefix = "package/"
	}
	files := make(map[string]bool, len(scan.entries))
	for _, entry := range scan.entries {
		if entry.IsDir {
			continue
		}
		files[entry.Path] = true
		if rootPrefix != "" && !strings.HasPrefix(entry.Path, rootPrefix) {
			report.addError("stray-file", "archive", "files outside the package directory are not allowed", entry.Path)
		}
	}
	manifestPath := rootPrefix + "package.json"
	if !files[manifestPath] {
		report.addError("missing-package-json", "archive", "package.json not found at the package root", manifestPath)
		return
	}
	data, err := readTGZMember(ra, size, manifestPath, packageJSONCapBytes)
	if err != nil {
		report.addError("unreadable-package-json", "package.json", "package.json cannot be read within the size cap", manifestPath)
		return
	}
	var parsed pluginPackageJSON
	if err := common.Unmarshal(data, &parsed); err != nil {
		report.addError("invalid-package-json", "package.json", "package.json is not valid JSON", manifestPath)
		return
	}
	validatePluginIdentity(&parsed, report)
	validatePluginScripts(parsed, report)
	if parsed.Codey.Host == "" && parsed.Codey.Client == "" {
		report.addError("missing-plugin-entry", "codey", "codey.host or codey.client must be declared", manifestPath)
	}
	for _, declared := range []struct {
		field string
		value string
	}{
		{"host", parsed.Codey.Host},
		{"client", parsed.Codey.Client},
	} {
		if declared.value == "" {
			continue
		}
		resolved, ok := resolvePackagePath(rootPrefix, declared.value)
		if !ok {
			report.addError("unsafe-declared-file", "codey."+declared.field, "declared file must stay inside the package", "")
			continue
		}
		if !files[resolved] {
			report.addError("missing-declared-file", "codey."+declared.field, "declared file is missing from the archive", resolved)
		}
	}
	for _, skill := range parsed.Codey.Skills {
		if skill.Path == "" {
			continue
		}
		resolved, ok := resolvePackagePath(rootPrefix, skill.Path)
		if !ok {
			report.addError("unsafe-declared-file", "codey.skills", "declared skill path must stay inside the package", "")
			continue
		}
		if !files[resolved] && !hasFileUnder(files, resolved+"/") {
			report.addError("missing-declared-file", "codey.skills", "declared skill path is missing from the archive", resolved)
		}
	}
	report.Extracted["pluginId"] = parsed.Codey.Id
	report.Extracted["pluginName"] = parsed.Name
	report.Extracted["pluginVersion"] = parsed.Version
}

func validatePluginIdentity(parsed *pluginPackageJSON, report *ValidationReport) {
	if parsed.Name == "" || len(parsed.Name) > 214 {
		report.addError("invalid-plugin-name", "name", "package.json name must be 1-214 characters", "")
	}
	normalized, ok := normalizePluginVersion(parsed.Version)
	if !ok {
		report.addError("invalid-plugin-version", "version", "package.json version must be numeric MAJOR.MINOR.PATCH; pre-release and build metadata are not supported", "")
	} else if normalized != parsed.Version {
		report.addWarning("version-normalized", "version", "package.json version was normalized to strict semver "+normalized, "")
		parsed.Version = normalized
	}
	if !pluginIdPattern.MatchString(parsed.Codey.Id) {
		report.addError("invalid-plugin-id", "codey.id", "codey.id must be lowercase ascii letters, digits, dot, underscore or dash", "")
	}
}

// normalizePluginVersion accepts the lenient numeric shapes real packages
// ship ("v1.2.3", "1.2", "1", or leading zeros) and rewrites them into the
// strict semver the contract requires. Anything with pre-release or build
// metadata is refused: stripping it would silently change what the version
// means.
func normalizePluginVersion(raw string) (string, bool) {
	trimmed := strings.TrimSpace(raw)
	trimmed = strings.TrimPrefix(trimmed, "v")
	trimmed = strings.TrimPrefix(trimmed, "V")
	if trimmed == "" || strings.ContainsAny(trimmed, "+-") {
		return "", false
	}
	parts := strings.Split(trimmed, ".")
	if len(parts) > 3 {
		return "", false
	}
	numbers := make([]string, len(parts))
	for i, part := range parts {
		if part == "" || len(part) > 9 {
			return "", false
		}
		for _, r := range part {
			if r < '0' || r > '9' {
				return "", false
			}
		}
		n, err := strconv.Atoi(part)
		if err != nil {
			return "", false
		}
		numbers[i] = strconv.Itoa(n)
	}
	for len(numbers) < 3 {
		numbers = append(numbers, "0")
	}
	return strings.Join(numbers, "."), true
}

func validatePluginScripts(parsed pluginPackageJSON, report *ValidationReport) {
	for _, name := range lifecycleScriptNames {
		if _, exists := parsed.Scripts[name]; exists {
			report.addWarning("lifecycle-script", "scripts."+name, "lifecycle scripts never run during desktop installs; verify the plugin works without them", "")
		}
	}
	if len(parsed.Bin) > 0 {
		report.addWarning("bin-entry", "bin", "bin entries are ignored; the desktop never creates executables from a package", "")
	}
}

func resolvePackagePath(rootPrefix, declared string) (string, bool) {
	trimmed := strings.TrimPrefix(declared, "./")
	if trimmed == "" || strings.HasPrefix(trimmed, "/") || strings.Contains(trimmed, "\\") || strings.Contains(trimmed, "..") {
		return "", false
	}
	return rootPrefix + trimmed, true
}

func hasFileUnder(files map[string]bool, prefix string) bool {
	for path := range files {
		if strings.HasPrefix(path, prefix) {
			return true
		}
	}
	return false
}
