# Domain Model

```mermaid
erDiagram
  Tenant ||--o{ TenantMembership : has
  User ||--o{ TenantMembership : joins
  Tenant ||--o{ StoredFile : owns
  User ||--o{ StoredFile : uploads
  StoredFile ||--o{ FileChunk : splits_into
  StoredFile ||--o{ UploadSession : tracked_by
  Tenant ||--o{ UploadSession : scopes
```

## Tenant

- Schema/model: `prisma/schema.prisma` — `model Tenant`
- Primary business logic: `src/repositories/tenantRepository.ts` and quota decisions in `src/services/fileService.ts` / `src/services/uploadService.ts`
- Why it exists: carries the isolation boundary, quota, and usage accounting for every file operation.

## User

- Schema/model: `prisma/schema.prisma` — `model User`
- Primary business logic: `src/repositories/userRepository.ts` and `src/lib/auth/session.ts`
- Why it exists: identifies the authenticated actor and platform-level privileges.

## TenantMembership

- Schema/model: `prisma/schema.prisma` — `model TenantMembership`
- Primary business logic: `src/repositories/membershipRepository.ts` and `src/lib/auth/permissions.ts`
- Why it exists: gives a user a role inside exactly one tenant context at a time.

## StoredFile

- Schema/model: `prisma/schema.prisma` — `model StoredFile`
- Primary business logic: `src/services/fileService.ts`
- Why it exists: stores queryable file metadata, owner, status, visibility, and total size.

## FileChunk

- Schema/model: `prisma/schema.prisma` — `model FileChunk`
- Primary business logic: `src/services/uploadService.ts` and `src/lib/storage/localReplicaStorage.ts`
- Why it exists: tracks each uploaded part, its checksum, and where both replicas were stored.

## UploadSession

- Schema/model: `prisma/schema.prisma` — `model UploadSession`
- Primary business logic: `src/services/uploadService.ts`
- Why it exists: captures multipart upload state, expected part count, expiry, and idempotency.

## Signed Download Token

- Schema/model: no table; it is stateless by design
- Primary business logic: `src/lib/security/signedUrls.ts` and `src/services/accessService.ts`
- Why it exists: grants time-limited download access without persisting another table for each token.

## Prisma schema vs. the code that actually runs

`prisma/schema.prisma` is a design document; the running code enforces the same rules by hand in the in-memory repositories. Where the two must agree:

| Prisma constraint | Line | In-memory equivalent | Same behaviour? |
| --- | --- | --- | --- |
| `TenantMembership @@unique([tenantId, userId])` | 79 | `findByTenantAndUser()` returns the first match | Only if the seed has no duplicates (it does not) |
| `FileChunk @@unique([fileId, partNumber])` | 118 | `uploadPart()` looks up `findChunkByPart()` and reuses the chunk id on retry (`src/services/uploadService.ts:62-80`) | Yes for sequential retries. Two *concurrent* uploads of the same part can both see "no existing chunk" before either upserts, because `uploadPart()` awaits file writes between the check and the upsert |
| `UploadSession @@unique([tenantId, idempotencyKey])` | 138 | linear scan in `findByIdempotencyKey()` (`src/repositories/uploadSessionRepository.ts:53-66`) | Yes: `initiateUpload()` is synchronous, so two calls cannot interleave within one Node process |

## Lifecycle of a `StoredFile`

```
UPLOADING --completeUpload()--> READY --deleteFile()--> DELETED
     \__________________deleteFile()_________________/
```

- `UPLOADING → READY` only when the chunk count equals `expectedParts`, parts are exactly `1..N`, the summed size equals both the client's `expectedTotalSize` and the size declared at initiate, and quota allows it (`uploadService.ts:121-149`).
- Any state → `DELETED` deletes chunk blobs first, then chunk rows, then marks the file (`src/services/fileService.ts:104-114`). Usage is released only if the file was `READY` (`:116-121`).
- There is no `UPLOADING → ABANDONED`. An expired session rejects further writes (`uploadService.ts:181-183`) but leaves the file `UPLOADING` and its chunk files on disk.
