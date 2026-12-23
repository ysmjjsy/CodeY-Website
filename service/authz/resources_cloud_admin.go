package authz

const ResourceCloudAdmin = "cloud_admin"

var (
	CloudAdminRead    = Permission{Resource: ResourceCloudAdmin, Action: ActionRead}
	CloudAdminReview  = Permission{Resource: ResourceCloudAdmin, Action: ActionReview}
	CloudAdminOperate = Permission{Resource: ResourceCloudAdmin, Action: ActionOperate}
)

func init() {
	RegisterResource(ResourceDefinition{
		Resource: ResourceCloudAdmin,
		LabelKey: "Cloud resources",
		Actions: []ActionDefinition{
			{
				Action:         ActionRead,
				LabelKey:       "Read cloud resources",
				DescriptionKey: "View cloud resource plans, orders, instances, nodes, and events.",
				DefaultRoles:   []string{BuiltInRoleAdmin},
			},
			{
				Action:         ActionReview,
				LabelKey:       "Review cloud resource orders",
				DescriptionKey: "Approve or reject cloud resource orders waiting for review.",
				DefaultRoles:   []string{BuiltInRoleAdmin},
			},
			{
				Action:         ActionOperate,
				LabelKey:       "Operate cloud resources",
				DescriptionKey: "Manage plans and nodes, retry or power instances, delete instances, and refund orders.",
				DefaultRoles:   []string{BuiltInRoleAdmin},
			},
		},
	})
}
