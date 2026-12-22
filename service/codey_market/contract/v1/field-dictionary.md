# CodeY Market contract v1 field dictionary

The JSON Schemas beside this file are normative. This file only names ownership and
meaning of fields that both repositories serialize.

## Snapshot (`fixtures/catalog.snapshot.json`)

- `schemaVersion`: contract version. A client refuses a higher version it cannot parse.
- `catalogRevision`: decimal string strictly increasing on every publish, curation,
  unlist, relist, revoke, or re-sign. Compare as an integer, never as text.
- `issuedAt` / `expiresAt`: RFC 3339 UTC. Signatures cover these values. A 304 extends
  nothing.
- `entries`: listed extensions. An entry is omitted only when it is unlisted or has no
  distributable release; `revokedReleases` is never pruned.
- `entries[].extensionId`: stable public identity. `kind` and `slug` never change.
- `entries[].distribution`: `bundled` entries come only from the application release
  manifest; `market` entries are reviewed in the admin console. A bundled entry never
  carries a downloadable payload.
- `entries[].category`: stable category key. Plugin keys are the existing desktop
  filter keys `productivity`, `dev`, `research`, `media`, `channel`.
- `entries[].releases`: currently distributable releases, sorted by semantic version
  descending. The first element is the recommended release.
- `releases[].manifestSha256`: SHA-256 of the raw manifest bytes returned by
  `GET /releases/:releaseId/manifest`, not of a re-serialized object.
- `releases[].payload.sha256` / `sizeBytes`: digest and length of the exact downloaded
  bytes. An S3 ETag never substitutes for this digest.
- `revokedReleases`: append-only facts. A client keeps a revocation after the release
  disappears from `entries`.

## Manifest (`fixtures/manifest.*.json`)

The manifest repeats identity, version, compatibility and payload facts. It is signed
indirectly: its SHA-256 is inside the signed snapshot. Payload-specific fields are
present only for their format.

- `skill-zip`: `skillName` is the directory basename the desktop will restore.
- `mcp-json`: `name`, `transport`, `url`, `authMethod`, optional `headerNames` and
  `secretNames`. Secret names are references only; values are never accepted.
- `plugin-tgz`: `pluginId` is `package.json#codey.id`; `pluginName` is
  `package.json#name`.

## Signed envelope

`GET /api/codey/market/v1/catalog` returns the normal API envelope whose `data` is
`{keyId, payloadBase64, signatureBase64}`. Let `payload` be the base64-decoded bytes.
Verify Ed25519 over the ASCII domain prefix `codey-market-catalog-v1\n` followed by
`payload`, using the pinned public key for `keyId`. Only after verification parse
`payload` as the snapshot.

## Errors

`errors.json` maps each machine code to its default HTTP status. HTTP responses use
`{success:false, message, code, data}`. `message` is display fallback text; clients
branch on `code`. A release-specific failure names the release in `data.releaseId`.
