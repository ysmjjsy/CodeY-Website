package model

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// peerTestIdentity is one synthetic peer device for the directory tests.
type peerTestIdentity struct {
	deviceId  string
	edPublic  ed25519.PublicKey
	edPrivate ed25519.PrivateKey
	xPublic   []byte
}

func newPeerTestIdentity(t *testing.T) peerTestIdentity {
	t.Helper()
	public, private, err := ed25519.GenerateKey(rand.Reader)
	require.NoError(t, err)
	xPublic := make([]byte, 32)
	_, err = rand.Read(xPublic)
	require.NoError(t, err)
	return peerTestIdentity{
		deviceId:  PeerDeviceIdFor(public),
		edPublic:  public,
		edPrivate: private,
		xPublic:   xPublic,
	}
}

func (identity peerTestIdentity) device(displayName string) PeerDevice {
	return PeerDevice{
		DeviceId:      identity.deviceId,
		Ed25519Pubkey: base64.StdEncoding.EncodeToString(identity.edPublic),
		X25519Pubkey:  base64.StdEncoding.EncodeToString(identity.xPublic),
		DisplayName:   displayName,
		AvatarShape:   "circle",
		AvatarColor:   "ink",
	}
}

// setupPeerDirectoryDB opens one test database per dialect. MySQL and
// PostgreSQL run when their DSN environment variables are configured; the
// suite skips them otherwise, exactly like the other database-matrix tests.
func setupPeerDirectoryDB(t *testing.T, dialect string) *gorm.DB {
	t.Helper()
	var driver gorm.Dialector
	switch dialect {
	case "sqlite":
		driver = sqlite.Open(filepath.Join(t.TempDir(), "peer-directory.db"))
	case "mysql":
		dsn := os.Getenv("TEST_MYSQL_DSN")
		if dsn == "" {
			t.Skip("TEST_MYSQL_DSN is not configured")
		}
		driver = mysql.Open(dsn)
	case "postgres":
		dsn := os.Getenv("TEST_POSTGRES_DSN")
		if dsn == "" {
			t.Skip("TEST_POSTGRES_DSN is not configured")
		}
		driver = postgres.Open(dsn)
	default:
		t.Fatalf("unknown dialect %s", dialect)
	}
	db, err := gorm.Open(driver, &gorm.Config{})
	require.NoError(t, err)
	previousDB, previousType := DB, common.MainDatabaseType()
	DB = db
	common.SetMainDatabaseType(common.DatabaseType(dialect))
	t.Cleanup(func() {
		assert.NoError(t, db.Migrator().DropTable(
			&PeerDevice{}, &PeerFriendship{}, &PeerInviteToken{}, &PeerDropboxEnvelope{},
			&PeerPushRegistration{}, &User{},
		))
		DB = previousDB
		common.SetMainDatabaseType(previousType)
		sqlDB, err := db.DB()
		if err == nil {
			assert.NoError(t, sqlDB.Close())
		}
	})
	require.NoError(t, db.Migrator().DropTable(
		&PeerDevice{}, &PeerFriendship{}, &PeerInviteToken{}, &PeerDropboxEnvelope{},
		&PeerPushRegistration{},
	))
	require.NoError(t, db.AutoMigrate(
		&PeerDevice{}, &PeerFriendship{}, &PeerInviteToken{}, &PeerDropboxEnvelope{},
		&PeerPushRegistration{}, &User{},
	))
	return db
}

func createPeerTestUser(t *testing.T, username string) *User {
	t.Helper()
	user := &User{
		Username: username, Password: "unused", Role: common.RoleCommonUser,
		Status: common.UserStatusEnabled, Group: "default", AuthVersion: 1, AffCode: username,
	}
	require.NoError(t, DB.Create(user).Error)
	return user
}

func peerTestInviteHash(token string) string {
	digest := sha256.Sum256([]byte(token))
	return hex.EncodeToString(digest[:])
}

func TestPeerDirectoryDatabaseMatrix(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			setupPeerDirectoryDB(t, dialect)
			now := common.GetTimestamp()

			alice := createPeerTestUser(t, "peer-alice")
			bob := createPeerTestUser(t, "peer-bob")
			carol := createPeerTestUser(t, "peer-carol")
			aliceDevice := newPeerTestIdentity(t)
			bobDevice := newPeerTestIdentity(t)
			carolDevice := newPeerTestIdentity(t)

			// Registration refuses a device id that does not hash to the key.
			wrong := aliceDevice.device("Alice MacBook")
			wrong.DeviceId = bobDevice.deviceId
			require.ErrorIs(t, UpsertPeerDevice(alice.Id, &wrong, now), ErrPeerDeviceInvalid)

			registered := aliceDevice.device("Alice MacBook")
			require.NoError(t, UpsertPeerDevice(alice.Id, &registered, now))
			require.NoError(t, UpsertPeerDevice(alice.Id, &registered, now+1))
			devices, err := ListPeerDevices(alice.Id)
			require.NoError(t, err)
			require.Len(t, devices, 1)
			assert.Equal(t, aliceDevice.deviceId, devices[0].DeviceId)
			require.NoError(t, UpsertPeerDevice(bob.Id, ptrDevice(bobDevice.device("Bob PC")), now))

			// A single-use invite creates both friendship rows.
			token := "invite-token-alice"
			require.NoError(t, CreatePeerInvite(alice.Id, peerTestInviteHash(token), now, now+PeerInviteTTLSeconds))
			require.NoError(t, AcceptPeerInvite(peerTestInviteHash(token), bob.Id, now+1))
			require.ErrorIs(t, AcceptPeerInvite(peerTestInviteHash(token), carol.Id, now+2), ErrPeerInviteUnavailable)
			require.ErrorIs(t, AcceptPeerInvite(peerTestInviteHash("never-issued"), carol.Id, now+2), ErrPeerInviteUnavailable)

			// Self-invites and expired invites are unavailable.
			require.NoError(t, CreatePeerInvite(alice.Id, peerTestInviteHash("self-token"), now, now+PeerInviteTTLSeconds))
			require.ErrorIs(t, AcceptPeerInvite(peerTestInviteHash("self-token"), alice.Id, now+1), ErrPeerInviteUnavailable)
			require.NoError(t, CreatePeerInvite(alice.Id, peerTestInviteHash("stale-token"), now, now+10))
			require.ErrorIs(t, AcceptPeerInvite(peerTestInviteHash("stale-token"), carol.Id, now+11), ErrPeerInviteUnavailable)

			aliceFriends, err := ListPeerFriends(alice.Id)
			require.NoError(t, err)
			require.Len(t, aliceFriends, 1)
			assert.Equal(t, bob.Id, aliceFriends[0].UserId)
			assert.Equal(t, bob.Username, aliceFriends[0].Username)
			require.Len(t, aliceFriends[0].Devices, 1)
			assert.Equal(t, bobDevice.deviceId, aliceFriends[0].Devices[0].DeviceId)
			bobFriends, err := ListPeerFriends(bob.Id)
			require.NoError(t, err)
			require.Len(t, bobFriends, 1)
			assert.Equal(t, alice.Id, bobFriends[0].UserId)

			// A drop to a non-friend or to an unregistered recipient device
			// is refused without revealing which.
			ciphertext := []byte("sealed-payload")
			envelope := PeerDropboxEnvelope{
				EnvelopeId:        "drop-0001",
				SenderUserId:      alice.Id,
				SenderDeviceId:    aliceDevice.deviceId,
				RecipientUserId:   carol.Id,
				RecipientDeviceId: bobDevice.deviceId,
				Ciphertext:        base64.StdEncoding.EncodeToString(ciphertext),
				ByteSize:          int64(len(ciphertext)),
			}
			require.ErrorIs(t, PutPeerDropboxEnvelope(&envelope, now), ErrPeerDropboxRecipientUnavailable)
			unknownDevice := envelope
			unknownDevice.RecipientUserId = bob.Id
			unknownDevice.RecipientDeviceId = carolDevice.deviceId
			require.ErrorIs(t, PutPeerDropboxEnvelope(&unknownDevice, now), ErrPeerDropboxRecipientUnavailable)

			// A real drop is stored, retried idempotently, and listed for
			// the recipient only.
			envelope.RecipientUserId = bob.Id
			envelope.RecipientDeviceId = bobDevice.deviceId
			require.NoError(t, PutPeerDropboxEnvelope(&envelope, now))
			require.NoError(t, PutPeerDropboxEnvelope(&envelope, now+1))
			bobEnvelopes, err := ListPeerDropboxEnvelopes(bob.Id, now+2)
			require.NoError(t, err)
			require.Len(t, bobEnvelopes, 1)
			assert.Equal(t, envelope.EnvelopeId, bobEnvelopes[0].EnvelopeId)
			assert.Equal(t, envelope.Ciphertext, bobEnvelopes[0].Ciphertext)
			aliceEnvelopes, err := ListPeerDropboxEnvelopes(alice.Id, now+2)
			require.NoError(t, err)
			assert.Empty(t, aliceEnvelopes)

			// Expired envelopes are physically deleted by the sweep that
			// every listing runs.
			expired := PeerDropboxEnvelope{
				EnvelopeId:        "drop-expired",
				SenderUserId:      alice.Id,
				SenderDeviceId:    aliceDevice.deviceId,
				RecipientUserId:   bob.Id,
				RecipientDeviceId: bobDevice.deviceId,
				Ciphertext:        envelope.Ciphertext,
				ByteSize:          envelope.ByteSize,
				CreatedAt:         now - PeerDropboxTTLSeconds - 10,
				ExpiresAt:         now - 1,
			}
			require.NoError(t, DB.Create(&expired).Error)
			bobEnvelopes, err = ListPeerDropboxEnvelopes(bob.Id, now+3)
			require.NoError(t, err)
			require.Len(t, bobEnvelopes, 1)
			var expiredCount int64
			require.NoError(t, DB.Model(&PeerDropboxEnvelope{}).Where("envelope_id = ?", "drop-expired").Count(&expiredCount).Error)
			assert.Zero(t, expiredCount)

			// The signed receipt must verify against the recipient device's
			// key, and a verified receipt deletes the ciphertext at once.
			ackMessage := PeerDropboxAckMessage(envelope.EnvelopeId, ciphertext)
			wrongSignature := base64.StdEncoding.EncodeToString(ed25519.Sign(aliceDevice.edPrivate, ackMessage))
			require.ErrorIs(t, AckPeerDropboxEnvelope(bob.Id, envelope.EnvelopeId, wrongSignature, now+4), ErrPeerDropboxAckInvalid)
			rightSignature := base64.StdEncoding.EncodeToString(ed25519.Sign(bobDevice.edPrivate, ackMessage))
			require.NoError(t, AckPeerDropboxEnvelope(bob.Id, envelope.EnvelopeId, rightSignature, now+4))
			var remaining int64
			require.NoError(t, DB.Model(&PeerDropboxEnvelope{}).Where("envelope_id = ?", envelope.EnvelopeId).Count(&remaining).Error)
			assert.Zero(t, remaining)
			require.ErrorIs(t, AckPeerDropboxEnvelope(bob.Id, envelope.EnvelopeId, rightSignature, now+5), ErrPeerDropboxEnvelopeNotFound)

			// The pending cap bounds one sender's stored envelopes.
			for i := range PeerDropboxMaxPendingPerSender {
				filler := PeerDropboxEnvelope{
					EnvelopeId:        fmt.Sprintf("drop-fill-%03d", i),
					SenderUserId:      alice.Id,
					SenderDeviceId:    aliceDevice.deviceId,
					RecipientUserId:   bob.Id,
					RecipientDeviceId: bobDevice.deviceId,
					Ciphertext:        envelope.Ciphertext,
					ByteSize:          envelope.ByteSize,
					CreatedAt:         now,
					ExpiresAt:         now + PeerDropboxTTLSeconds,
				}
				require.NoError(t, DB.Create(&filler).Error)
			}
			overCap := envelope
			overCap.EnvelopeId = "drop-over-cap"
			require.ErrorIs(t, PutPeerDropboxEnvelope(&overCap, now+6), ErrPeerDropboxFull)

			// Removing the friendship deletes both directions and every
			// pending envelope between the two accounts.
			require.NoError(t, DeletePeerFriend(bob.Id, alice.Id))
			require.ErrorIs(t, DeletePeerFriend(bob.Id, alice.Id), ErrPeerFriendNotFound)
			var friendshipCount int64
			require.NoError(t, DB.Model(&PeerFriendship{}).Where("user_id IN ?", []int{alice.Id, bob.Id}).Count(&friendshipCount).Error)
			assert.Zero(t, friendshipCount)
			var betweenCount int64
			require.NoError(t, DB.Model(&PeerDropboxEnvelope{}).
				Where("(sender_user_id = ? AND recipient_user_id = ?) OR (sender_user_id = ? AND recipient_user_id = ?)", alice.Id, bob.Id, bob.Id, alice.Id).
				Count(&betweenCount).Error)
			assert.Zero(t, betweenCount)
		})
	}
}

func TestPeerDropboxStoresOnlyCiphertext(t *testing.T) {
	setupPeerDirectoryDB(t, "sqlite")
	now := common.GetTimestamp()
	alice := createPeerTestUser(t, "peer-cipher-alice")
	bob := createPeerTestUser(t, "peer-cipher-bob")
	aliceDevice := newPeerTestIdentity(t)
	bobDevice := newPeerTestIdentity(t)
	require.NoError(t, UpsertPeerDevice(alice.Id, ptrDevice(aliceDevice.device("Alice")), now))
	require.NoError(t, UpsertPeerDevice(bob.Id, ptrDevice(bobDevice.device("Bob")), now))
	require.NoError(t, CreatePeerInvite(alice.Id, peerTestInviteHash("cipher-invite"), now, now+PeerInviteTTLSeconds))
	require.NoError(t, AcceptPeerInvite(peerTestInviteHash("cipher-invite"), bob.Id, now))

	plaintext := "TOP-SECRET-RESOURCE-BODY"
	ciphertext := []byte("aead:" + "9f3a2c" + plaintext[len(plaintext)-4:])
	envelope := PeerDropboxEnvelope{
		EnvelopeId:        "drop-cipher",
		SenderUserId:      alice.Id,
		SenderDeviceId:    aliceDevice.deviceId,
		RecipientUserId:   bob.Id,
		RecipientDeviceId: bobDevice.deviceId,
		Ciphertext:        base64.StdEncoding.EncodeToString(ciphertext),
		ByteSize:          int64(len(ciphertext)),
	}
	require.NoError(t, PutPeerDropboxEnvelope(&envelope, now))

	var stored PeerDropboxEnvelope
	require.NoError(t, DB.Where("envelope_id = ?", envelope.EnvelopeId).First(&stored).Error)
	serialized := fmt.Sprintf("%+v", stored)
	assert.NotContains(t, serialized, plaintext)
	assert.Equal(t, base64.StdEncoding.EncodeToString(ciphertext), stored.Ciphertext)
}

func ptrDevice(device PeerDevice) *PeerDevice {
	return &device
}

// TestPeerPushRegistrationLifecycle covers the push registration table across
// the database matrix: upsert refresh, the directory membership requirement,
// device-deletion cascade, and the token-conditional cleanup APNs dead-token
// handling depends on.
func TestPeerPushRegistrationLifecycle(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			setupPeerDirectoryDB(t, dialect)
			now := common.GetTimestamp()

			alice := createPeerTestUser(t, "push-alice")
			alicePhone := newPeerTestIdentity(t)
			require.NoError(t, UpsertPeerDevice(alice.Id, ptrDevice(alicePhone.device("Alice Phone")), now))

			token := strings.Repeat("ab", 32)
			registration := &PeerPushRegistration{
				DeviceId:    alicePhone.deviceId,
				Platform:    PeerPushPlatformAPNs,
				PushToken:   token,
				Environment: PeerPushEnvironmentProduction,
			}

			// A registration requires its directory device first.
			orphan := &PeerPushRegistration{
				DeviceId:    newPeerTestIdentity(t).deviceId,
				Platform:    PeerPushPlatformAPNs,
				PushToken:   token,
				Environment: PeerPushEnvironmentProduction,
			}
			require.ErrorIs(t, UpsertPeerPushRegistration(alice.Id, orphan, now), ErrPeerDeviceInvalid)

			// Register, then refresh: the overwrite keeps created_at and moves
			// the token, because APNs rotates tokens under the same device.
			require.NoError(t, UpsertPeerPushRegistration(alice.Id, registration, now))
			rotated := &PeerPushRegistration{
				DeviceId:    alicePhone.deviceId,
				Platform:    PeerPushPlatformAPNs,
				PushToken:   strings.Repeat("cd", 32),
				Environment: PeerPushEnvironmentSandbox,
			}
			require.NoError(t, UpsertPeerPushRegistration(alice.Id, rotated, now+10))
			loaded, found, err := GetPeerPushRegistration(alice.Id, alicePhone.deviceId, PeerPushPlatformAPNs)
			require.NoError(t, err)
			require.True(t, found)
			assert.Equal(t, strings.Repeat("cd", 32), loaded.PushToken)
			assert.Equal(t, PeerPushEnvironmentSandbox, loaded.Environment)
			assert.Equal(t, now, loaded.CreatedAt, "a refresh must not rewrite the original registration time")
			assert.Equal(t, now+10, loaded.UpdatedAt)

			// The token-conditional delete is what dead-token cleanup uses: it
			// must refuse to remove the row when the token has moved on.
			require.NoError(t, DeletePeerPushRegistrationByToken(alice.Id, alicePhone.deviceId, PeerPushPlatformAPNs, token))
			_, found, err = GetPeerPushRegistration(alice.Id, alicePhone.deviceId, PeerPushPlatformAPNs)
			require.NoError(t, err)
			assert.True(t, found, "a stale token must not delete the rotated registration")
			require.NoError(t, DeletePeerPushRegistrationByToken(alice.Id, alicePhone.deviceId, PeerPushPlatformAPNs, strings.Repeat("cd", 32)))
			_, found, err = GetPeerPushRegistration(alice.Id, alicePhone.deviceId, PeerPushPlatformAPNs)
			require.NoError(t, err)
			assert.False(t, found)

			// Deleting the device deletes its push registrations with it.
			require.NoError(t, UpsertPeerPushRegistration(alice.Id, registration, now+20))
			require.NoError(t, DeletePeerDevice(alice.Id, alicePhone.deviceId))
			_, found, err = GetPeerPushRegistration(alice.Id, alicePhone.deviceId, PeerPushPlatformAPNs)
			require.NoError(t, err)
			assert.False(t, found, "device deletion must cascade to push registrations")

			// Sign-out deletion of what does not exist is success.
			require.NoError(t, DeletePeerPushRegistrations(alice.Id, alicePhone.deviceId))
		})
	}
}
