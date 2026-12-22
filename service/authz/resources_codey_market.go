package authz

const (
	ResourceCodeyMarket = "codey_market"

	ActionEdit    = "edit"
	ActionPublish = "publish"
	ActionRevoke  = "revoke"
)

var (
	CodeyMarketRead    = Permission{Resource: ResourceCodeyMarket, Action: ActionRead}
	CodeyMarketEdit    = Permission{Resource: ResourceCodeyMarket, Action: ActionEdit}
	CodeyMarketReview  = Permission{Resource: ResourceCodeyMarket, Action: ActionReview}
	CodeyMarketPublish = Permission{Resource: ResourceCodeyMarket, Action: ActionPublish}
	CodeyMarketRevoke  = Permission{Resource: ResourceCodeyMarket, Action: ActionRevoke}
)

func init() {
	RegisterResource(ResourceDefinition{
		Resource: ResourceCodeyMarket,
		LabelKey: "CodeY Market",
		Actions: []ActionDefinition{
			{
				Action:         ActionRead,
				DefaultRoles:   []string{BuiltInRoleAdmin},
				LabelKey:       "Read CodeY market administration",
				DescriptionKey: "View extensions, releases, validation reports, status, and the audit ledger without secrets or temporary URLs.",
			},
			{
				Action:         ActionEdit,
				DefaultRoles:   []string{BuiltInRoleAdmin},
				LabelKey:       "Edit CodeY market drafts",
				DescriptionKey: "Create extensions and releases, edit draft metadata, upload packages and media. Uploading invalidates earlier approvals.",
			},
			{
				Action:         ActionReview,
				DefaultRoles:   []string{BuiltInRoleAdmin},
				LabelKey:       "Review CodeY market releases",
				DescriptionKey: "Approve or reject submitted releases. Approval binds the payload digest, the metadata revision, and the reviewer.",
			},
			{
				Action:         ActionPublish,
				DefaultRoles:   []string{BuiltInRoleAdmin},
				LabelKey:       "Publish CodeY market releases",
				DescriptionKey: "Publish approved releases, unlist or relist extensions, edit curation, and re-sign the catalog.",
			},
			{
				Action:         ActionRevoke,
				LabelKey:       "Revoke CodeY market releases",
				DescriptionKey: "Emergency-revoke a published release. Revocation is terminal and blocks new downloads.",
			},
		},
	})
}
