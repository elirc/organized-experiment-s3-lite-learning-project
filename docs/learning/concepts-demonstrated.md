# Concepts Demonstrated

## Service layer
Where to look: `src/services/fileService.ts` — `initiateUpload()` and `deleteFile()` own business rules instead of the route layer.
Also see: `src/services/uploadService.ts` for multipart-specific state transitions.
Risk if wrong: Route handlers become fat, inconsistent, and hard to secure.

## Repository pattern
Where to look: `src/repositories/fileRepository.ts` — `listByTenant()`, `findByIdAndTenant()`, and `upsertChunk()` encapsulate persistence concerns.
Also see: `src/repositories/uploadSessionRepository.ts` for idempotency-keyed session access.
Risk if wrong: Tenant scoping and persistence invariants get copied inconsistently across the codebase.

## Validation boundary
Where to look: `src/lib/validation/fileSchemas.ts` — `parseInitiateUploadInput()` rejects malformed and nonsensical payloads before services run.
Also see: `src/app/api/files/route.ts` where the boundary is applied before `fileService.initiateUpload()`.
Risk if wrong: Bad request shapes leak into business logic and create invalid state.

## Auth/session flow
Where to look: `src/lib/auth/session.ts` — `requireSessionFromHeaders()` derives the tenant-aware session from repositories.
Also see: `src/lib/http/routeContext.ts` for how API routes call it consistently.
Risk if wrong: Users can spoof tenant context or roles by editing headers.

## Role-based access control
Where to look: `src/lib/auth/permissions.ts` — `tenantRoleRank`, `canCreateOrUploadFiles()`, and `canDeleteFile()`.
Also see: `src/lib/auth/guards.ts` for the throwing guard functions services use.
Risk if wrong: Viewers gain write privileges or one tenant can act on another tenant's files.

## Status transitions
Where to look: `src/services/uploadService.ts` — `completeUpload()` is the `UPLOADING -> READY` transition gate.
Also see: `src/services/fileService.ts` `deleteFile()` for the `READY/UPLOADING -> DELETED` path.
Risk if wrong: Incomplete uploads become downloadable or deleted files keep consuming quota.

## Multi-tenancy
Where to look: `src/repositories/fileRepository.ts` — tenant-scoped query methods, especially `findByIdAndTenant()`.
Also see: `src/lib/auth/session.ts` where membership is required for the active tenant.
Risk if wrong: Cross-tenant metadata leaks or unauthorized file access.

## Quota accounting
Where to look: `src/services/uploadService.ts` — `completeUpload()` checks tenant quota before marking a file `READY`.
Also see: `src/repositories/tenantRepository.ts` `adjustUsageBytes()` and `src/services/fileService.ts` `deleteFile()`.
Risk if wrong: Tenants overrun quota silently or usage drifts away from reality.

## Redundant storage
Where to look: `src/lib/storage/localReplicaStorage.ts` — `writeChunk()` duplicates writes and `readChunk()` fails over between replicas.
Also see: `src/repositories/fileRepository.ts` where both replica paths are persisted per chunk.
Risk if wrong: A single missing file becomes permanent data loss despite claiming redundancy.

## Signed URL design
Where to look: `src/lib/security/signedUrls.ts` — `createSignedDownloadToken()` and `verifySignedDownloadToken()`.
Also see: `src/services/accessService.ts` `downloadFile()` for where token validation is enforced before bytes leave the system.
Risk if wrong: Expired or tampered URLs keep working and private files leak.

## Idempotent request handling
Where to look: `src/services/fileService.ts` — `initiateUpload()` consults `findByIdempotencyKey()` before creating a new upload session.
Also see: `src/repositories/uploadSessionRepository.ts` for how idempotency keys are stored per tenant.
Risk if wrong: Client retries create duplicate uploads and duplicate quota charges.

---

# Concepts in depth: mechanism, limit, check

The checks marked *(run)* were executed for these docs with `node --experimental-transform-types --test` against the real `createAppContainer()`; outputs are quoted.

## Replicated writes are not the same as integrity

**Mechanism.** `writeChunk()` writes the same buffer to `replica-a/...` and `replica-b/...` and returns the SHA-256 of the buffer (`src/lib/storage/localReplicaStorage.ts:45-55`). `readChunk()` tries A, and only if *reading* A throws does it try B (`:58-72`).

**Limit.** A checksum that is never verified protects nothing at read time. A disk that returns wrong bytes without an I/O error defeats both replicas.

**Check (run).** Overwrite replica A of a completed upload and download it. Output: `downloaded: HELLO WORLD`. Then delete replica A instead of overwriting it: the download returned the original `hello world` from B. Failover works for *missing* data, not for *wrong* data.

## Multipart upload as a small state machine

**Mechanism.** Initiate creates a file in `UPLOADING` and a session in `OPEN` with a one-hour expiry (`src/services/fileService.ts:67-87`). Parts can arrive in any order and be re-sent. Complete is the only way to `READY`, and it re-derives everything from stored chunks rather than trusting the client (`src/services/uploadService.ts:121-143`).

**Check.** Why does `completeUpload()` compare the summed chunk sizes with *both* `input.expectedTotalSize` and `file.sizeBytes`?
*Answer:* the first catches a client whose idea of the file differs from what it uploaded; the second stops a client from initiating a small file (passing the quota check at `fileService.ts:63`) and then uploading a large one. Both must match (`uploadService.ts:141-143`).

## Quota: reserve nothing, charge at completion

**Mechanism.** `initiateUpload()` checks `usageBytes + sizeBytes <= quota` but does not reserve (`fileService.ts:63-65`). `completeUpload()` checks again and charges (`uploadService.ts:145-163`).

**Consequence.** Many uploads can be initiated against the same free space; whichever completes first wins, and the rest fail at completion with "would exceed tenant quota". The code comment at `uploadService.ts:165-166` explains the choice: abandoned uploads should not hold quota. The cost is that a client can spend a long upload only to be refused at the end.

## HMAC-signed, stateless download tokens

**Mechanism.** Token = `base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, JSON))` (`src/lib/security/signedUrls.ts:19-27`). Verification recomputes the HMAC over the decoded body, compares lengths, then `timingSafeEqual`, then parses and checks expiry (`:29-59`).

**Limits.** Tokens cannot be revoked individually. The default secret is a constant in `src/server/container.ts:56`. Both are normal for a learning build; both matter in production.

**Check.** Why compare lengths before `timingSafeEqual`?
*Answer:* `timingSafeEqual` throws if the buffers differ in length. Without the length check, a truncated signature would surface as a 500 rather than a clean rejection.

## Idempotent initiation

**Check.** What does a second `initiateUpload()` with the same `idempotencyKey` return, and does it re-check quota?
*Answer:* the original file and session with `reused: true`, and **no**: the quota check comes after the idempotency lookup (`fileService.ts:49-65`). That is correct: a retry of an accepted request should not start failing because usage changed in between.
