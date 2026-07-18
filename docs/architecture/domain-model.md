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
