package model

import (
	"errors"

	"gorm.io/gorm"
)

// Peer push registrations bind a peer device to a platform push token (APNs
// first; the platform column leaves the row shape open for FCM). They are the
// one part of the push pipeline with durable state: everything a registration
// carries is replaceable public routing material — the token addresses the
// device, never the account, and it unlocks nothing by itself. Tokens rotate
// at the platform's pleasure, so refresh is an overwrite and deletion is
// unconditional: a stale token costs one failed delivery at most, never a
// correctness problem.

const (
	// PeerPushPlatformAPNs is the Apple Push Notification service. It is the
	// only platform with a delivery implementation today; the column exists
	// so adding FCM is a data-shape decision already made.
	PeerPushPlatformAPNs = "apns"
	// PeerPushEnvironmentProduction and PeerPushEnvironmentSandbox select the
	// APNs host. The environment is a property of the client build (its
	// provisioning profile decides which host issued the token), so it
	// travels with the registration rather than the server configuration.
	PeerPushEnvironmentProduction = "production"
	PeerPushEnvironmentSandbox    = "sandbox"
)

// PeerPushRegistration is one device's current push token for one platform.
// The unique key mirrors the device directory: a device belongs to one
// account, and one device holds at most one token per platform.
type PeerPushRegistration struct {
	Id          int    `json:"id"`
	UserId      int    `json:"-" gorm:"index;uniqueIndex:idx_peer_push_device_platform"`
	DeviceId    string `json:"device_id" gorm:"type:varchar(64);uniqueIndex:idx_peer_push_device_platform"`
	Platform    string `json:"platform" gorm:"type:varchar(16);uniqueIndex:idx_peer_push_device_platform"`
	PushToken   string `json:"push_token" gorm:"type:varchar(512)"`
	Environment string `json:"environment" gorm:"type:varchar(16)"`
	CreatedAt   int64  `json:"created_at" gorm:"type:bigint"`
	UpdatedAt   int64  `json:"updated_at" gorm:"type:bigint"`
}

func (PeerPushRegistration) TableName() string {
	return "peer_push_registrations"
}

// UpsertPeerPushRegistration registers or refreshes one device's push token.
// The device itself must be registered to the same account first: a push
// registration without its directory row is undeliverable routing material,
// and refusing it here keeps the table a strict subset of the directory.
func UpsertPeerPushRegistration(userID int, registration *PeerPushRegistration, now int64) error {
	registered, err := IsPeerDeviceRegistered(userID, registration.DeviceId)
	if err != nil {
		return err
	}
	if !registered {
		return ErrPeerDeviceInvalid
	}
	registration.UserId = userID
	registration.UpdatedAt = now
	return DB.Transaction(func(tx *gorm.DB) error {
		var existing PeerPushRegistration
		err := tx.Where(
			"user_id = ? AND device_id = ? AND platform = ?",
			userID, registration.DeviceId, registration.Platform,
		).First(&existing).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			registration.CreatedAt = now
			return tx.Create(registration).Error
		}
		if err != nil {
			return err
		}
		registration.Id = existing.Id
		registration.CreatedAt = existing.CreatedAt
		return tx.Model(&PeerPushRegistration{}).Where("id = ?", existing.Id).Updates(map[string]any{
			"push_token":  registration.PushToken,
			"environment": registration.Environment,
			"updated_at":  now,
		}).Error
	})
}

// GetPeerPushRegistration loads the current registration for one device and
// platform. The boolean reports presence so a missing registration is not an
// error the caller must parse.
func GetPeerPushRegistration(userID int, deviceId, platform string) (*PeerPushRegistration, bool, error) {
	var registration PeerPushRegistration
	err := DB.Where(
		"user_id = ? AND device_id = ? AND platform = ?",
		userID, deviceId, platform,
	).First(&registration).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return &registration, true, nil
}

// DeletePeerPushRegistrations removes every push registration of one device.
// It is not an error when none exist: device deletion and sign-out both call
// this unconditionally.
func DeletePeerPushRegistrations(userID int, deviceId string) error {
	return DB.Where("user_id = ? AND device_id = ?", userID, deviceId).
		Delete(&PeerPushRegistration{}).Error
}

// DeletePeerPushRegistrationByToken removes one registration only while it
// still carries the token the caller delivered to. APNs declares a token dead
// some time after the client replaced it; without the token guard the cleanup
// of a stale delivery would delete the fresh registration that superseded it.
func DeletePeerPushRegistrationByToken(userID int, deviceId, platform, pushToken string) error {
	return DB.Where(
		"user_id = ? AND device_id = ? AND platform = ? AND push_token = ?",
		userID, deviceId, platform, pushToken,
	).Delete(&PeerPushRegistration{}).Error
}
