package codey_market

// Wire shapes of the market contract v1. The snapshot/manifest structs
// serialize to the exact JSON the desktop verifies; optional fields use
// omitempty because the schema forbids additional properties, and localized
// text keeps every locale the operator entered.

type LocalizedText map[string]string

type SnapshotRelease struct {
	ReleaseId       string           `json:"releaseId"`
	Version         string           `json:"version"`
	MinCodeYVersion string           `json:"minCodeYVersion"`
	Targets         []string         `json:"targets"`
	PublishedAt     string           `json:"publishedAt"`
	ManifestSha256  string           `json:"manifestSha256"`
	Changelog       LocalizedText    `json:"changelog,omitempty"`
	Payload         *SnapshotPayload `json:"payload,omitempty"`
}

type SnapshotPayload struct {
	Format      string   `json:"format"`
	Sha256      string   `json:"sha256"`
	SizeBytes   int64    `json:"sizeBytes"`
	SkillName   string   `json:"skillName,omitempty"`
	Name        string   `json:"name,omitempty"`
	Transport   string   `json:"transport,omitempty"`
	URL         string   `json:"url,omitempty"`
	AuthMethod  string   `json:"authMethod,omitempty"`
	HeaderNames []string `json:"headerNames,omitempty"`
	SecretNames []string `json:"secretNames,omitempty"`
	PluginId    string   `json:"pluginId,omitempty"`
	PluginName  string   `json:"pluginName,omitempty"`
}

type SnapshotEntry struct {
	ExtensionId  string            `json:"extensionId"`
	Kind         string            `json:"kind"`
	Slug         string            `json:"slug"`
	Distribution string            `json:"distribution"`
	DisplayName  LocalizedText     `json:"displayName"`
	Summary      LocalizedText     `json:"summary"`
	Publisher    LocalizedText     `json:"publisher"`
	Category     string            `json:"category"`
	Icon         string            `json:"icon"`
	Rank         int               `json:"rank"`
	Featured     bool              `json:"featured"`
	Tags         []string          `json:"tags,omitempty"`
	Releases     []SnapshotRelease `json:"releases"`
}

type SnapshotRevocation struct {
	ExtensionId string `json:"extensionId"`
	ReleaseId   string `json:"releaseId"`
	Sha256      string `json:"sha256"`
	RevokedAt   string `json:"revokedAt"`
	ReasonCode  string `json:"reasonCode"`
}

type Snapshot struct {
	SchemaVersion   int                  `json:"schemaVersion"`
	CatalogRevision string               `json:"catalogRevision"`
	IssuedAt        string               `json:"issuedAt"`
	ExpiresAt       string               `json:"expiresAt"`
	Entries         []SnapshotEntry      `json:"entries"`
	RevokedReleases []SnapshotRevocation `json:"revokedReleases"`
}

type Manifest struct {
	SchemaVersion   int              `json:"schemaVersion"`
	ExtensionId     string           `json:"extensionId"`
	Kind            string           `json:"kind"`
	Slug            string           `json:"slug"`
	ReleaseId       string           `json:"releaseId"`
	Version         string           `json:"version"`
	Distribution    string           `json:"distribution"`
	MinCodeYVersion string           `json:"minCodeYVersion"`
	Targets         []string         `json:"targets"`
	PublishedAt     string           `json:"publishedAt"`
	Payload         *SnapshotPayload `json:"payload"`
}

// ValidationReport is what the admin console renders after an upload. Errors
// carry machine-readable codes plus the file path inside the archive when one
// applies; messages never echo credential values or raw upload bytes.
type ValidationReport struct {
	Valid     bool             `json:"valid"`
	Errors    []ValidationItem `json:"errors"`
	Warnings  []ValidationItem `json:"warnings"`
	Extracted map[string]any   `json:"extracted"`
}

type ValidationItem struct {
	Code    string `json:"code"`
	Field   string `json:"field"`
	Message string `json:"message"`
	Path    string `json:"path,omitempty"`
}

func (r *ValidationReport) addError(code, field, message, path string) {
	r.Valid = false
	if len(r.Errors) >= 32 {
		return
	}
	if len(path) > 1024 {
		path = ""
	}
	r.Errors = append(r.Errors, ValidationItem{Code: code, Field: field, Message: message, Path: path})
}

func (r *ValidationReport) addWarning(code, field, message, path string) {
	if len(path) > 1024 {
		path = ""
	}
	if len(r.Warnings) < 32 {
		r.Warnings = append(r.Warnings, ValidationItem{Code: code, Field: field, Message: message, Path: path})
	}
}
