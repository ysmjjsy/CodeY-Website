package i18n

// Message keys of i18n/locales/*.yaml, for text the backend translates itself:
// errors returned to AI clients, emails and notifications. Web console messages
// are not listed here; the web console translates them (see common.Message).

// Errors returned to AI clients
const (
	MsgDatabaseError          = "common.database_error"
	MsgAuthUserBanned         = "auth.user_banned"
	MsgTokenGetInfoFailed     = "token.get_info_failed"
	MsgTokenInvalid           = "token.invalid"
	MsgTokenNotProvided       = "token.not_provided"
	MsgTokenStatusUnavailable = "token.status_unavailable"

	MsgAuthClientIPUnresolved     = "auth.client_ip_unresolved"
	MsgAuthTokenIPNotAllowed      = "auth.token_ip_not_allowed"
	MsgAuthTokenGroupForbidden    = "auth.token_group_forbidden"
	MsgAuthTokenGroupDeprecated   = "auth.token_group_deprecated"
	MsgAuthChannelSelectForbidden = "auth.channel_select_forbidden"

	MsgRateLimitReached      = "rate_limit.reached"
	MsgRateLimitTotalReached = "rate_limit.total_reached"

	MsgDistributorInvalidRequest               = "distributor.invalid_request"
	MsgDistributorInvalidChannelId             = "distributor.invalid_channel_id"
	MsgDistributorChannelDisabled              = "distributor.channel_disabled"
	MsgDistributorTokenNoModelAccess           = "distributor.token_no_model_access"
	MsgDistributorTokenModelForbidden          = "distributor.token_model_forbidden"
	MsgDistributorModelNameRequired            = "distributor.model_name_required"
	MsgDistributorInvalidPlayground            = "distributor.invalid_playground_request"
	MsgDistributorGroupAccessDenied            = "distributor.group_access_denied"
	MsgDistributorGetChannelFailed             = "distributor.get_channel_failed"
	MsgDistributorModelNotFound                = "distributor.model_not_found"
	MsgDistributorNoAvailableChannel           = "distributor.no_available_channel"
	MsgDistributorNoAvailableChannelTaskPlugin = "distributor.no_available_channel_task_plugin"
	MsgDistributorInvalidParseModel            = "distributor.invalid_request_parse_model"

	MsgQuotaUserInsufficient              = "quota.user_insufficient"
	MsgQuotaPreConsumeInsufficient        = "quota.pre_consume_insufficient"
	MsgQuotaSubscriptionInsufficient      = "quota.subscription_insufficient"
	MsgPackageQuotaInsufficient           = "package.quota_insufficient"
	MsgPackageExpired                     = "package.expired"
	MsgPackageUnavailable                 = "package.unavailable"
	MsgPackageModelForbidden              = "package.model_forbidden"
	MsgPackageRequestUnsupported          = "package.request_unsupported"
	MsgPackageNoAvailableChannel          = "package.no_available_channel"
	MsgPackageNotOnSale                   = "package.not_on_sale"
	MsgPackageSKUNotFound                 = "package.sku_not_found"
	MsgPackageSelfPurchase                = "package.self_purchase"
	MsgPackageSameRealnameDeal            = "package.same_realname_deal"
	MsgPackageBuyerUnverified             = "package.buyer_unverified"
	MsgPackagePurchaseInsufficient        = "package.purchase_insufficient"
	MsgNotifyPackageQuotaLowTitle         = "package.quota_low_title"
	MsgNotifyPackageTerminatedTitle       = "notify.package_terminated_title"
	MsgNotifyPackageTerminatedContent     = "notify.package_terminated_content"
	MsgNotifyRealnameApprovedTitle        = "notify.realname_approved_title"
	MsgNotifyRealnameApprovedContent      = "notify.realname_approved_content"
	MsgNotifyRealnameRejectedTitle        = "notify.realname_rejected_title"
	MsgNotifyRealnameRejectedContent      = "notify.realname_rejected_content"
	MsgNotifyCloudExpiring3dTitle         = "notify.cloud_expiring_3d_title"
	MsgNotifyCloudExpiring3dContent       = "notify.cloud_expiring_3d_content"
	MsgNotifyCloudExpiring1dTitle         = "notify.cloud_expiring_1d_title"
	MsgNotifyCloudExpiring1dContent       = "notify.cloud_expiring_1d_content"
	MsgNotifyCloudUnknownContainerTitle   = "notify.cloud_unknown_container_title"
	MsgNotifyCloudUnknownContainerContent = "notify.cloud_unknown_container_content"
	MsgRelayModelPriceNotConfigured       = "relay.model_price_not_configured"
	MsgRelayModelPriceNotConfiguredAdmin  = "relay.model_price_not_configured_admin"
	MsgRelayTaskUsagePriceUnsupported     = "relay.task_usage_price_unsupported"
	MsgRelaySharedTaskPriceNeedsOverride  = "relay.shared_task_price_needs_override"
	MsgRelayTaskPriceNotConfigured        = "relay.task_price_not_configured"
	MsgRelayTaskChannelDisabled           = "relay.task_channel_disabled"
	MsgRelayGroupSaturated                = "relay.group_saturated"
	MsgRelayGroupUpstreamSaturated        = "relay.group_upstream_saturated"
	MsgRelayRetryGetChannelFailed         = "relay.retry_get_channel_failed"
	MsgRelayRetryNoAvailableChannel       = "relay.retry_no_available_channel"
	MsgRelayAccessTokenUnsupported        = "relay.access_token_unsupported"
	MsgRelayRequestRejected               = "relay.request_rejected"
	MsgRelayRequestPluginFailed           = "relay.request_plugin_failed"
	MsgRelayResponseRejected              = "relay.response_rejected"
)

// Emails and the name of the token created at registration, in the
// recipient's language
const (
	MsgUserDefaultTokenName = "user.default_token_name"

	MsgEmailVerificationSubject  = "email.verification.subject"
	MsgEmailVerificationGreeting = "email.verification.greeting"
	MsgEmailVerificationCode     = "email.verification.code"
	MsgEmailVerificationValidity = "email.verification.validity"

	MsgEmailPasswordResetSubject      = "email.password_reset.subject"
	MsgEmailPasswordResetGreeting     = "email.password_reset.greeting"
	MsgEmailPasswordResetLink         = "email.password_reset.link"
	MsgEmailPasswordResetLinkFallback = "email.password_reset.link_fallback"
	MsgEmailPasswordResetValidity     = "email.password_reset.validity"

	MsgEmailBindingSubject     = "email.binding.subject"
	MsgEmailBindingNewIntro    = "email.binding.new_intro"
	MsgEmailBindingOldIntro    = "email.binding.old_intro"
	MsgEmailBindingCode        = "email.binding.code"
	MsgEmailBindingNewValidity = "email.binding.new_validity"
	MsgEmailBindingOldValidity = "email.binding.old_validity"

	MsgEmailSecurityNoticeSubject = "email.security_notice.subject"
	MsgEmailSecurityNoticeChanged = "email.security_notice.changed"
	MsgEmailSecurityNoticeAdvice  = "email.security_notice.advice"

	MsgSecurityEventPasswordUpdated      = "email.security_event.password_updated"
	MsgSecurityEventEmailChangeRequested = "email.security_event.email_change_requested"
	MsgSecurityEventEmailChanged         = "email.security_event.email_changed"
	MsgSecurityEventEmailConfirmed       = "email.security_event.email_confirmed"
	MsgSecurityEventLoginLinked          = "email.security_event.login_linked"
	MsgSecurityEventLoginUnlinked        = "email.security_event.login_unlinked"
	MsgSecurityEventWeChatLinked         = "email.security_event.wechat_linked"
)

// Low-quota notices, in the recipient's saved language
const (
	MsgNotifyQuotaLowTitle             = "notify.quota_low_title"
	MsgNotifySubscriptionQuotaLowTitle = "notify.subscription_quota_low_title"
	MsgNotifyQuotaLowBark              = "notify.quota_low_bark"
	MsgNotifyQuotaLowGotify            = "notify.quota_low_gotify"
	MsgNotifyQuotaLowEmail             = "notify.quota_low_email"
)

// Channel notices sent to administrators who receive them and to model update
// watchers
const (
	MsgChannelNotifyDisabledSubject  = "channel.notify_disabled_subject"
	MsgChannelNotifyDisabledContent  = "channel.notify_disabled_content"
	MsgChannelNotifyEnabledSubject   = "channel.notify_enabled_subject"
	MsgChannelNotifyEnabledContent   = "channel.notify_enabled_content"
	MsgChannelNotifyScheduledSubject = "channel.notify_scheduled_subject"
	MsgChannelTestCompletedSubject   = "channel.test_completed_subject"
	MsgChannelTestCompletedContent   = "channel.test_completed_content"
	MsgChannelResponseTimeExceeded   = "channel.response_time_exceeded"

	MsgChannelUpstreamUpdateNotifySubject   = "channel.upstream_update_notify_subject"
	MsgChannelUpstreamUpdateSummary         = "channel.upstream_update_summary"
	MsgChannelUpstreamUpdateChangedChannels = "channel.upstream_update_changed_channels"
	MsgChannelUpstreamUpdateMoreChannels    = "channel.upstream_update_more_channels"
	MsgChannelUpstreamUpdateAddedModels     = "channel.upstream_update_added_models"
	MsgChannelUpstreamUpdateRemovedModels   = "channel.upstream_update_removed_models"
	MsgChannelUpstreamUpdateFailedChannels  = "channel.upstream_update_failed_channels"
	MsgChannelUpstreamUpdateMoreOmitted     = "channel.upstream_update_more_omitted"
)

// Peer push notification copy, in the recipient device's account language.
// The wording is deliberately generic: a push hint carries a category and a
// count and never any content, so the alert cannot name what it announces.
const (
	MsgPushApprovalPendingTitle = "push.approval_pending_title"
	MsgPushApprovalPendingBody  = "push.approval_pending_body"
	MsgPushRunSettledTitle      = "push.run_settled_title"
	MsgPushRunSettledBody       = "push.run_settled_body"
	MsgPushQuestionPendingTitle = "push.question_pending_title"
	MsgPushQuestionPendingBody  = "push.question_pending_body"
)
