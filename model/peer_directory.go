package model

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"strings"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// The peer directory (C3.2) is a zero-knowledge rendezvous: it stores public
// keys, account friendships, single-use invite hashes, and end-to-end
// encrypted envelopes. It never sees a plaintext resource, blueprint, or
// room payload, and an envelope's ciphertext is physically deleted the
// moment its recipient presents a signed acknowledgement.

const (
	// PeerDeviceIdPrefix starts every self-certifying device id.
	PeerDeviceIdPrefix = "peer-"
	// PeerDeviceIdHexLength is the number of hex characters after the
	// prefix: the first 16 bytes of the key digest.
	PeerDeviceIdHexLength = 32
	// PeerInviteTTLSeconds is how long a single-use invite token lives.
	PeerInviteTTLSeconds int64 = 7 * 24 * 60 * 60
	// PeerDropboxTTLSeconds is how long an unacknowledged envelope lives
	// before the sweep deletes it.
	PeerDropboxTTLSeconds int64 = 7 * 24 * 60 * 60
	// PeerDropboxMaxEnvelopeBytes caps one stored ciphertext. The desktop
	// refuses to seal larger payloads, so a client that exceeds this is
	// misbehaving rather than unlucky.
	PeerDropboxMaxEnvelopeBytes = 12 << 20
	// PeerDropboxMaxPendingPerSender bounds one sender's stored envelopes.
	PeerDropboxMaxPendingPerSender = 64
	// PeerDropboxAckDomain prefixes every acknowledgement signature so a
	// signature made for another purpose can never acknowledge an envelope.
	PeerDropboxAckDomain = "codey-peer-dropbox-ack-v1"
)

var (
	ErrPeerDeviceInvalid               = errors.New("peer device registration is invalid")
	ErrPeerInviteUnavailable           = errors.New("peer invite is unavailable")
	ErrPeerFriendNotFound              = errors.New("peer friend not found")
	ErrPeerDropboxRecipientUnavailable = errors.New("peer drop-box recipient is unavailable")
	ErrPeerDropboxFull                 = errors.New("peer drop-box is full for this sender")
	ErrPeerDropboxEnvelopeNotFound     = errors.New("peer drop-box envelope not found")
	ErrPeerDropboxAckInvalid           = errors.New("peer drop-box acknowledgement is invalid")
	ErrPeerRequestInvalid              = errors.New("peer request is invalid")
)

// PeerDevice is one installation's registered public identity. Keys are
// public material only; the private half never leaves the desktop vault.
type PeerDevice struct {
	Id            int    `json:"id"`
	UserId        int    `json:"-" gorm:"index;uniqueIndex:idx_peer_device_owner"`
	DeviceId      string `json:"device_id" gorm:"type:varchar(64);uniqueIndex:idx_peer_device_owner;index"`
	Ed25519Pubkey string `json:"ed25519_pubkey" gorm:"type:varchar(64)"`
	X25519Pubkey  string `json:"x25519_pubkey" gorm:"type:varchar(64)"`
	DisplayName   string `json:"display_name" gorm:"type:varchar(64)"`
	AvatarShape   string `json:"avatar_shape" gorm:"type:varchar(16)"`
	AvatarColor   string `json:"avatar_color" gorm:"type:varchar(16)"`
	CreatedAt     int64  `json:"created_at" gorm:"type:bigint"`
	UpdatedAt     int64  `json:"updated_at" gorm:"type:bigint"`
}

func (PeerDevice) TableName() string {
	return "peer_devices"
}

// PeerFriendship is one direction of an account friendship. A confirmed
// friendship has two rows, written in one transaction.
type PeerFriendship struct {
	Id           int   `json:"id"`
	UserId       int   `json:"user_id" gorm:"uniqueIndex:idx_peer_friendship_pair;index"`
	FriendUserId int   `json:"friend_user_id" gorm:"uniqueIndex:idx_peer_friendship_pair;index"`
	CreatedAt    int64 `json:"created_at" gorm:"type:bigint"`
}

func (PeerFriendship) TableName() string {
	return "peer_friendships"
}

// PeerInviteToken is a single-use invite. Only the SHA-256 fingerprint of
// the token is stored, so a database leak cannot mint friendships.
type PeerInviteToken struct {
	Id            int    `json:"id"`
	TokenHash     string `json:"-" gorm:"type:varchar(64);uniqueIndex"`
	InviterUserId int    `json:"inviter_user_id" gorm:"index"`
	CreatedAt     int64  `json:"created_at" gorm:"type:bigint"`
	ExpiresAt     int64  `json:"expires_at" gorm:"type:bigint"`
	UsedAt        int64  `json:"used_at" gorm:"type:bigint"`
	UsedByUserId  int    `json:"used_by_user_id" gorm:"type:bigint"`
}

func (PeerInviteToken) TableName() string {
	return "peer_invite_tokens"
}

// PeerDropboxEnvelope is one end-to-end encrypted payload waiting for an
// offline recipient. The gateway cannot open it and never tries.
type PeerDropboxEnvelope struct {
	Id                int    `json:"id"`
	EnvelopeId        string `json:"envelope_id" gorm:"type:varchar(64);uniqueIndex"`
	SenderUserId      int    `json:"sender_user_id" gorm:"index"`
	SenderDeviceId    string `json:"sender_device_id" gorm:"type:varchar(64)"`
	RecipientUserId   int    `json:"recipient_user_id" gorm:"index"`
	RecipientDeviceId string `json:"recipient_device_id" gorm:"type:varchar(64)"`
	Ciphertext        string `json:"ciphertext" gorm:"type:text"`
	ByteSize          int64  `json:"byte_size" gorm:"type:bigint"`
	CreatedAt         int64  `json:"created_at" gorm:"type:bigint"`
	ExpiresAt         int64  `json:"expires_at" gorm:"type:bigint;index"`
}

func (PeerDropboxEnvelope) TableName() string {
	return "peer_dropbox_envelopes"
}

// PeerFriend is one friend account with the public devices it registered.
type PeerFriend struct {
	UserId      int          `json:"user_id"`
	Username    string       `json:"username"`
	DisplayName string       `json:"display_name"`
	Devices     []PeerDevice `json:"devices"`
}

// PeerDeviceIdFor derives the self-certifying device id of one Ed25519
// public key. Registration refuses any id that does not match its key, so a
// device id can never be claimed on someone else's behalf.
func PeerDeviceIdFor(public []byte) string {
	hasher := sha256.New()
	hasher.Write([]byte("codey-peer-device-v1"))
	hasher.Write(public)
	digest := hasher.Sum(nil)
	return PeerDeviceIdPrefix + hex.EncodeToString(digest[:16])
}

// PeerDropboxAckMessage is the exact byte string an acknowledgement signs:
// the domain, the envelope id, and the SHA-256 of the ciphertext bytes.
// The desktop signs it with the recipient device's Ed25519 key.
func PeerDropboxAckMessage(envelopeId string, ciphertext []byte) []byte {
	digest := sha256.Sum256(ciphertext)
	return []byte(PeerDropboxAckDomain + "\n" + envelopeId + "\n" + hex.EncodeToString(digest[:]))
}

// UpsertPeerDevice registers or refreshes one device of one account. The id
// must hash to the presented Ed25519 key.
func UpsertPeerDevice(userID int, device *PeerDevice, now int64) error {
	if !validPeerDeviceId(device.DeviceId) {
		return ErrPeerDeviceInvalid
	}
	public, err := base64.StdEncoding.DecodeString(device.Ed25519Pubkey)
	if err != nil || len(public) != ed25519.PublicKeySize {
		return ErrPeerDeviceInvalid
	}
	if PeerDeviceIdFor(public) != device.DeviceId {
		return ErrPeerDeviceInvalid
	}
	if _, err := base64.StdEncoding.DecodeString(device.X25519Pubkey); err != nil {
		return ErrPeerDeviceInvalid
	}
	device.UserId = userID
	device.UpdatedAt = now
	return DB.Transaction(func(tx *gorm.DB) error {
		var existing PeerDevice
		err := tx.Where("user_id = ? AND device_id = ?", userID, device.DeviceId).First(&existing).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			device.CreatedAt = now
			return tx.Create(device).Error
		}
		if err != nil {
			return err
		}
		device.Id = existing.Id
		device.CreatedAt = existing.CreatedAt
		return tx.Model(&PeerDevice{}).Where("id = ?", existing.Id).Updates(map[string]any{
			"ed25519_pubkey": device.Ed25519Pubkey,
			"x25519_pubkey":  device.X25519Pubkey,
			"display_name":   device.DisplayName,
			"avatar_shape":   device.AvatarShape,
			"avatar_color":   device.AvatarColor,
			"updated_at":     now,
		}).Error
	})
}

func validPeerDeviceId(deviceId string) bool {
	if !strings.HasPrefix(deviceId, PeerDeviceIdPrefix) {
		return false
	}
	hexPart := strings.TrimPrefix(deviceId, PeerDeviceIdPrefix)
	if len(hexPart) != PeerDeviceIdHexLength {
		return false
	}
	for _, r := range hexPart {
		if (r < '0' || r > '9') && (r < 'a' || r > 'f') {
			return false
		}
	}
	return true
}

// IsPeerDeviceRegistered reports whether the device id belongs to the
// account. The live relay hub asks this once at connect time and once per
// forwarded frame so a deleted device stops receiving traffic immediately.
func IsPeerDeviceRegistered(userID int, deviceId string) (bool, error) {
	var count int64
	err := DB.Model(&PeerDevice{}).Where("user_id = ? AND device_id = ?", userID, deviceId).Count(&count).Error
	return count > 0, err
}

// ListPeerDevices lists one account's registered devices.
func ListPeerDevices(userID int) ([]PeerDevice, error) {
	devices := make([]PeerDevice, 0)
	err := DB.Where("user_id = ?", userID).Order("created_at ASC").Order("id ASC").Find(&devices).Error
	return devices, err
}

// DeletePeerDevice removes one device of one account together with its push
// registrations: a device that no longer exists must not keep an APNs address
// the relay could still deliver to.
func DeletePeerDevice(userID int, deviceId string) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ? AND device_id = ?", userID, deviceId).Delete(&PeerDevice{}).Error; err != nil {
			return err
		}
		return tx.Where("user_id = ? AND device_id = ?", userID, deviceId).Delete(&PeerPushRegistration{}).Error
	})
}

// CreatePeerInvite stores one invite hash. The plaintext token exists only
// in the HTTP response that carried it.
func CreatePeerInvite(inviterUserID int, tokenHash string, now, expiresAt int64) error {
	return DB.Create(&PeerInviteToken{
		TokenHash:     tokenHash,
		InviterUserId: inviterUserID,
		CreatedAt:     now,
		ExpiresAt:     expiresAt,
	}).Error
}

// AcceptPeerInvite consumes one invite and writes both friendship rows in
// one transaction. The conditional update makes the token single-use even
// under concurrent accepts.
func AcceptPeerInvite(tokenHash string, userID int, now int64) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		var invite PeerInviteToken
		err := tx.Where("token_hash = ?", tokenHash).First(&invite).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrPeerInviteUnavailable
		}
		if err != nil {
			return err
		}
		if invite.UsedAt != 0 || invite.ExpiresAt <= now || invite.InviterUserId == userID {
			return ErrPeerInviteUnavailable
		}
		var inviterCount int64
		if err := tx.Model(&User{}).Where("id = ?", invite.InviterUserId).Count(&inviterCount).Error; err != nil {
			return err
		}
		if inviterCount == 0 {
			return ErrPeerInviteUnavailable
		}
		result := tx.Model(&PeerInviteToken{}).
			Where("id = ? AND used_at = 0 AND expires_at > ?", invite.Id, now).
			Updates(map[string]any{"used_at": now, "used_by_user_id": userID})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected != 1 {
			return ErrPeerInviteUnavailable
		}
		pairs := []PeerFriendship{
			{UserId: invite.InviterUserId, FriendUserId: userID, CreatedAt: now},
			{UserId: userID, FriendUserId: invite.InviterUserId, CreatedAt: now},
		}
		return tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&pairs).Error
	})
}

// ListPeerFriends lists one account's friends with their registered public
// devices.
func ListPeerFriends(userID int) ([]PeerFriend, error) {
	friendships := make([]PeerFriendship, 0)
	if err := DB.Where("user_id = ?", userID).Order("created_at ASC").Find(&friendships).Error; err != nil {
		return nil, err
	}
	friendIDs := make([]int, 0, len(friendships))
	for _, friendship := range friendships {
		friendIDs = append(friendIDs, friendship.FriendUserId)
	}
	if len(friendIDs) == 0 {
		return []PeerFriend{}, nil
	}
	users := make([]User, 0, len(friendIDs))
	if err := DB.Select("id", "username", "display_name").Where("id IN ?", friendIDs).Find(&users).Error; err != nil {
		return nil, err
	}
	devices := make([]PeerDevice, 0)
	if err := DB.Where("user_id IN ?", friendIDs).Order("created_at ASC").Order("id ASC").Find(&devices).Error; err != nil {
		return nil, err
	}
	devicesByUser := make(map[int][]PeerDevice, len(users))
	for _, device := range devices {
		devicesByUser[device.UserId] = append(devicesByUser[device.UserId], device)
	}
	friends := make([]PeerFriend, 0, len(users))
	for _, user := range users {
		friend := PeerFriend{
			UserId:      user.Id,
			Username:    user.Username,
			DisplayName: user.DisplayName,
			Devices:     devicesByUser[user.Id],
		}
		if friend.Devices == nil {
			friend.Devices = []PeerDevice{}
		}
		friends = append(friends, friend)
	}
	return friends, nil
}

// DeletePeerFriend removes a friendship in both directions and physically
// deletes every pending envelope between the two accounts.
func DeletePeerFriend(userID, friendUserID int) error {
	if userID == friendUserID {
		return ErrPeerRequestInvalid
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		result := tx.Where("user_id = ? AND friend_user_id = ?", userID, friendUserID).Delete(&PeerFriendship{})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return ErrPeerFriendNotFound
		}
		if err := tx.Where("user_id = ? AND friend_user_id = ?", friendUserID, userID).Delete(&PeerFriendship{}).Error; err != nil {
			return err
		}
		return tx.Where(
			"(sender_user_id = ? AND recipient_user_id = ?) OR (sender_user_id = ? AND recipient_user_id = ?)",
			userID, friendUserID, friendUserID, userID,
		).Delete(&PeerDropboxEnvelope{}).Error
	})
}

// PutPeerDropboxEnvelope stores one ciphertext for an offline friend. The
// same envelope id may be retried idempotently; a conflicting reuse is
// refused.
func PutPeerDropboxEnvelope(envelope *PeerDropboxEnvelope, now int64) error {
	return DB.Transaction(func(tx *gorm.DB) error {
		var friendshipCount int64
		if err := tx.Model(&PeerFriendship{}).
			Where("user_id = ? AND friend_user_id = ?", envelope.SenderUserId, envelope.RecipientUserId).
			Count(&friendshipCount).Error; err != nil {
			return err
		}
		if friendshipCount == 0 {
			return ErrPeerDropboxRecipientUnavailable
		}
		var recipientDeviceCount int64
		if err := tx.Model(&PeerDevice{}).
			Where("user_id = ? AND device_id = ?", envelope.RecipientUserId, envelope.RecipientDeviceId).
			Count(&recipientDeviceCount).Error; err != nil {
			return err
		}
		if recipientDeviceCount == 0 {
			return ErrPeerDropboxRecipientUnavailable
		}
		var senderDeviceCount int64
		if err := tx.Model(&PeerDevice{}).
			Where("user_id = ? AND device_id = ?", envelope.SenderUserId, envelope.SenderDeviceId).
			Count(&senderDeviceCount).Error; err != nil {
			return err
		}
		if senderDeviceCount == 0 {
			return ErrPeerRequestInvalid
		}
		var existing PeerDropboxEnvelope
		err := tx.Where("envelope_id = ?", envelope.EnvelopeId).First(&existing).Error
		if err == nil {
			if existing.SenderUserId == envelope.SenderUserId &&
				existing.RecipientUserId == envelope.RecipientUserId &&
				existing.Ciphertext == envelope.Ciphertext {
				return nil
			}
			return ErrPeerRequestInvalid
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		var pending int64
		if err := tx.Model(&PeerDropboxEnvelope{}).
			Where("sender_user_id = ? AND expires_at > ?", envelope.SenderUserId, now).
			Count(&pending).Error; err != nil {
			return err
		}
		if pending >= PeerDropboxMaxPendingPerSender {
			return ErrPeerDropboxFull
		}
		envelope.CreatedAt = now
		envelope.ExpiresAt = now + PeerDropboxTTLSeconds
		return tx.Create(envelope).Error
	})
}

// ListPeerDropboxEnvelopes physically deletes expired envelopes, then lists
// the caller's pending ones.
func ListPeerDropboxEnvelopes(userID int, now int64) ([]PeerDropboxEnvelope, error) {
	if err := DB.Where("expires_at <= ?", now).Delete(&PeerDropboxEnvelope{}).Error; err != nil {
		return nil, err
	}
	envelopes := make([]PeerDropboxEnvelope, 0)
	err := DB.Where("recipient_user_id = ? AND expires_at > ?", userID, now).
		Order("created_at ASC").Order("id ASC").Find(&envelopes).Error
	return envelopes, err
}

// AckPeerDropboxEnvelope verifies the recipient device's signature over the
// envelope digest and then deletes the row. Deletion is the point: the
// ciphertext must not outlive its signed receipt.
func AckPeerDropboxEnvelope(userID int, envelopeId, signature string, now int64) error {
	var envelope PeerDropboxEnvelope
	err := DB.Where("envelope_id = ? AND recipient_user_id = ?", envelopeId, userID).First(&envelope).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return ErrPeerDropboxEnvelopeNotFound
	}
	if err != nil {
		return err
	}
	var device PeerDevice
	err = DB.Where("user_id = ? AND device_id = ?", userID, envelope.RecipientDeviceId).First(&device).Error
	if err != nil {
		return ErrPeerDropboxAckInvalid
	}
	public, err := base64.StdEncoding.DecodeString(device.Ed25519Pubkey)
	if err != nil || len(public) != ed25519.PublicKeySize {
		return ErrPeerDropboxAckInvalid
	}
	sig, err := base64.StdEncoding.DecodeString(signature)
	if err != nil || len(sig) != ed25519.SignatureSize {
		return ErrPeerDropboxAckInvalid
	}
	ciphertext, err := base64.StdEncoding.DecodeString(envelope.Ciphertext)
	if err != nil {
		return ErrPeerDropboxAckInvalid
	}
	if !ed25519.Verify(public, PeerDropboxAckMessage(envelope.EnvelopeId, ciphertext), sig) {
		return ErrPeerDropboxAckInvalid
	}
	return DB.Delete(&PeerDropboxEnvelope{}, "id = ?", envelope.Id).Error
}
