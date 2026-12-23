package cloudresource

import (
	"strings"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relaykit/dto"
	coreservice "github.com/QuantumNous/new-api/service"

	"github.com/bytedance/gopkg/util/gopool"
)

func formatCloudExpiry(expiresAt int64) string {
	return time.Unix(expiresAt, 0).UTC().Format("2006-01-02 15:04 UTC")
}

// notifyCloudExpiring sends the 3-day or 1-day expiry reminder to the owner.
// Delivery failures are logged only: the reminder is already recorded by the
// reminded_* marker, and retrying would spam.
func notifyCloudExpiring(instance *model.CloudResourceInstance, days int) {
	instanceId := instance.Id
	ownerId := instance.UserId
	instanceName := instance.Name
	expiresAt := instance.ExpiresAt
	gopool.Go(func() {
		user, err := model.GetUserById(ownerId, false)
		if err != nil {
			logCloud("failed to load cloud computer owner for expiry reminder", err)
			return
		}
		userSetting := user.GetSetting()
		titleKey := i18n.MsgNotifyCloudExpiring3dTitle
		contentKey := i18n.MsgNotifyCloudExpiring3dContent
		if days <= 1 {
			titleKey = i18n.MsgNotifyCloudExpiring1dTitle
			contentKey = i18n.MsgNotifyCloudExpiring1dContent
		}
		title := i18n.Translate(userSetting.Language, titleKey)
		content := i18n.Translate(userSetting.Language, contentKey, map[string]any{
			"Instance": instanceName,
			"Time":     formatCloudExpiry(expiresAt),
		})
		if err := coreservice.NotifyUser(ownerId, user.Email, userSetting, dto.NewNotify(dto.NotifyTypeCloudResource, title, content, nil)); err != nil {
			logCloud(common.LogText("failed to send cloud expiry reminder to user %d (instance %d)", ownerId, instanceId), err)
		}
	})
}

// notifyCloudUnknownContainer tells every administrator about a container that
// carries this site's label but has no matching database record, so the
// operator can investigate before anything else touches it.
func notifyCloudUnknownContainer(containerName string, instanceId int, siteId string) {
	name := containerName
	containerKey := instanceId
	site := siteId
	coreservice.NotifyCloudAdmins(func(lang string) (string, string) {
		title := i18n.Translate(lang, i18n.MsgNotifyCloudUnknownContainerTitle)
		content := i18n.Translate(lang, i18n.MsgNotifyCloudUnknownContainerContent, map[string]any{
			"Name":     name,
			"Instance": containerKey,
			"Site":     site,
		})
		return title, content
	})
}

// trimCloudNote bounds a user- or admin-supplied note before it is stored.
func trimCloudNote(note string, maxLen int) string {
	trimmed := strings.TrimSpace(note)
	if len(trimmed) > maxLen {
		trimmed = trimmed[:maxLen]
	}
	return trimmed
}
