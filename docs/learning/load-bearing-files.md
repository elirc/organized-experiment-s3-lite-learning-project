# Load-Bearing Files

## src/server/container.ts
- What it does: Assembles the database, repositories, storage adapter, services, and config into one app container.
- What calls it: `src/server/demoApp.ts`, `tests/helpers.ts`
- What it calls: `src/lib/db/inMemoryDatabase.ts`, `src/lib/db/demoSeed.ts`, all repository files, all service files
- What would break or become insecure if this file were wrong: Routes and tests could use inconsistent state or different secrets, which would make auth, signed URLs, and storage behavior diverge.
- What a junior engineer would likely miswrite here: Recreate dependencies in every route instead of centralizing them.

## src/lib/auth/session.ts
- What it does: Resolves `x-user-id` + `x-tenant-id` into a real `AuthenticatedSession`.
- What calls it: `src/lib/http/routeContext.ts`
- What it calls: `src/repositories/userRepository.ts`, `src/repositories/membershipRepository.ts`
- What would break or become insecure if this file were wrong: Users could impersonate roles or switch tenants by editing headers.
- What a junior engineer would likely miswrite here: Trust a role header from the request instead of deriving role from membership data.

## src/repositories/fileRepository.ts
- What it does: Owns file/chunk persistence and tenant-scoped queries.
- What calls it: `src/services/fileService.ts`, `src/services/uploadService.ts`, `src/services/accessService.ts`
- What it calls: `src/lib/db/inMemoryDatabase.ts`
- What would break or become insecure if this file were wrong: Cross-tenant file metadata or chunks could leak.
- What a junior engineer would likely miswrite here: Forget the `tenantId` filter in a query helper and accidentally reuse it everywhere.

## src/services/uploadService.ts
- What it does: Handles multipart part writes, retries, and the transition to `READY`.
- What calls it: `src/app/api/uploads/[sessionId]/parts/route.ts`, `src/app/api/uploads/[sessionId]/complete/route.ts`, tests
- What it calls: `src/lib/utils/base64.ts`, `src/repositories/fileRepository.ts`, `src/repositories/uploadSessionRepository.ts`, `src/repositories/tenantRepository.ts`, `src/lib/storage/localReplicaStorage.ts`
- What would break or become insecure if this file were wrong: Corrupt or incomplete files could be marked downloadable.
- What a junior engineer would likely miswrite here: Trust the client's "complete" call without verifying contiguous parts and real byte totals.

## src/lib/storage/localReplicaStorage.ts
- What it does: Writes two chunk replicas and reads with failover.
- What calls it: `src/services/uploadService.ts`, `src/services/fileService.ts`, `src/services/accessService.ts`
- What it calls: Node `fs/promises`, `path`, `crypto`
- What would break or become insecure if this file were wrong: Redundancy would be fake, deletes could orphan blobs, or downloads could silently truncate.
- What a junior engineer would likely miswrite here: Read only one replica and call the system redundant anyway.

## src/services/accessService.ts
- What it does: Generates signed URLs and reassembles downloadable file bytes.
- What calls it: `src/app/api/files/[fileId]/signed-url/route.ts`, `src/app/api/files/[fileId]/download/route.ts`
- What it calls: `src/lib/security/signedUrls.ts`, `src/lib/auth/guards.ts`, `src/repositories/fileRepository.ts`, `src/lib/storage/localReplicaStorage.ts`
- What would break or become insecure if this file were wrong: Private files could leak to anonymous callers or expired tokens could keep working.
- What a junior engineer would likely miswrite here: Validate the token format but forget to check that it matches the requested file and tenant.

## src/lib/validation/fileSchemas.ts
- What it does: Validates all request bodies before services run.
- What calls it: `src/app/api/files/route.ts`, `src/app/api/uploads/[sessionId]/parts/route.ts`, `src/app/api/uploads/[sessionId]/complete/route.ts`, `src/app/api/files/[fileId]/signed-url/route.ts`
- What it calls: `src/lib/http/apiErrors.ts`
- What would break or become insecure if this file were wrong: Invalid upload sessions and bad chunk payloads would reach deeper layers and create inconsistent state.
- What a junior engineer would likely miswrite here: Validate field types but skip cross-field invariants.

## prisma/schema.prisma
- What it does: Defines the production-target relational data model.
- What calls it: Future Prisma migrations/client generation; the docs use it as the schema source of truth.
- What it calls: Prisma generator and datasource only
- What would break or become insecure if this file were wrong: Repository assumptions about uniqueness, cascade behavior, and state relationships would drift from production persistence.
- What a junior engineer would likely miswrite here: Model file chunks without a uniqueness constraint on `(fileId, partNumber)`.

---

## Senior review notes (evidence-backed)

| File | Problem | Evidence |
| --- | --- | --- |
| `src/lib/storage/localReplicaStorage.ts` | Checksum never verified; sequential writes without temp files or fsync; delete errors swallowed | `:58-72`, `:45-48`, `:74-79` |
| `src/services/uploadService.ts` | Retry deletes the old blobs before the new write succeeds | `:68-77` |
| `src/services/accessService.ts` | Unscoped lookup leaks existence; whole file buffered in memory | `:69`, `:103-111` |
| `src/lib/auth/permissions.ts` | Viewers can mint signed URLs | `:62-67` |
| `src/lib/utils/base64.ts` | Lenient decoding stores truncated parts | `:16-17` |
| `src/server/container.ts` | Hard-coded default signing secret; no env lookup | `:56` |
| `src/app/api/files/[fileId]/download/route.ts` | Unescaped filename in `Content-Disposition` | `:34` |
