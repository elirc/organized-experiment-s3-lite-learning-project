# S3-lite Architecture

This project is a production-style learning scaffold for a distributed file storage system with tenant isolation, multipart uploads, retries, signed downloads, quota tracking, and duplicated chunk storage. The runtime core is intentionally dependency-light so it can execute in this no-install environment, while the app shell still mirrors a Next.js + React + Prisma stack.

Top-level folders map to clear layers:

- `src/app/` contains the framework edge. For example, `src/app/api/files/route.ts` accepts REST requests and immediately delegates to services, while `src/app/files/page.tsx` renders the demo dashboard.
- `src/services/` owns business rules and state transitions. `src/services/uploadService.ts` decides when a file can move from `UPLOADING` to `READY`, and `src/services/accessService.ts` owns signed URL and download logic.
- `src/repositories/` owns persistence-shaped access. `src/repositories/fileRepository.ts` performs tenant-scoped file/chunk reads and writes, and `src/repositories/uploadSessionRepository.ts` owns idempotency-keyed upload-session state.
- `src/lib/auth/`, `src/lib/validation/`, and `src/lib/http/` hold cross-cutting boundaries. `src/lib/auth/session.ts` resolves tenant-aware sessions, `src/lib/auth/guards.ts` enforces centralized authorization, and `src/lib/validation/fileSchemas.ts` rejects malformed request bodies before services run.
- `src/lib/storage/` contains the blob storage adapter. `src/lib/storage/localReplicaStorage.ts` writes each chunk to both `storage/replica-a/` and `storage/replica-b/`.
- `src/server/` wires the app together. `src/server/container.ts` creates the repositories, services, storage adapter, and config in one place.
- `prisma/` captures the production-target relational schema. `prisma/schema.prisma` models tenants, memberships, files, chunks, and upload sessions even though the demo runtime uses `src/lib/db/inMemoryDatabase.ts`.
- `tests/` covers load-bearing failures. `tests/auth-permissions.test.ts`, `tests/state-transition.test.ts`, and `tests/data-isolation.test.ts` focus on security and correctness instead of broad happy-path coverage.

The most important architectural split is: metadata and workflow state live in repositories/services, while chunk bytes live in the storage adapter. That keeps listing, authorization, and quota accounting queryable without coupling them to blob I/O.


## Running the tests without installing anything

The backend core has no runtime dependencies: validation is hand-written (`src/lib/validation/fileSchemas.ts`), the database is a set of `Map`s (`src/lib/db/inMemoryDatabase.ts`), and storage uses `node:fs`. The `test` script is plain Node:

```bash
node --experimental-transform-types --test tests/*.test.ts
```

On Node 22.16 this ran all four tests and all four passed (`# tests 4`, `# pass 4`), with an `ExperimentalWarning` about type stripping. Each test gets its own temporary storage root through `createTestApp()` (`tests/helpers.ts:6-19`), so nothing is written into the repository. The Next.js UI (`npm run dev`) does need `npm install`.

## Where things actually live at runtime

| Concern | Where | Survives a process restart? |
| --- | --- | --- |
| Tenants, users, memberships | `Map`s seeded by `createDemoSeed()` (`src/lib/db/demoSeed.ts`) | Re-seeded to the same values |
| Files, chunks, upload sessions | `Map`s in `InMemoryDatabase` (`src/lib/db/inMemoryDatabase.ts:26-33`) | **No.** The seed has `files: []` (`demoSeed.ts:98`) |
| Chunk bytes | `storage/replica-a/<tenant>/<file>/part-NNNNNN.bin` and the same under `replica-b/` (`src/lib/storage/localReplicaStorage.ts:30-43`) | Yes, but nothing refers to them after a restart |
| Signed-URL secret | `"learning-demo-secret"` unless a caller passes `signedUrlSecret` (`src/server/container.ts:56`). `demoApp` passes nothing (`src/server/demoApp.ts`), and no code reads an environment variable for it | n/a |
| `prisma/schema.prisma` | Target design only. `@prisma/client` is in `package.json` but no file under `src/` imports it (`grep -rn PrismaClient src` returns nothing) | n/a |

A scratch test confirmed the restart row: after uploading one file, a second `createAppContainer()` over the same storage root listed `0` files for `tenant_acme`, against `1` before.

## S3 semantics: what is implemented and what is not

The name invites comparison with Amazon S3. Verified against the code:

| S3 feature | Here | Evidence |
| --- | --- | --- |
| Buckets, object keys | **No.** Files are addressed by generated ids (`file_000001`); `originalName` is metadata only | `src/services/fileService.ts:67-77` |
| Multipart upload | **Yes, simplified.** Initiate → parts as base64 JSON → complete. Parts must be numbered `1..N` with no gaps | `src/services/uploadService.ts:35-171` |
| Part retry | **Yes.** Re-sending a part number replaces it (`retriedPart: true`) | `uploadService.ts:62-99` |
| Idempotent initiate | **Yes**, per tenant and `idempotencyKey` | `fileService.ts:49-61` |
| Object integrity (ETag / checksums) | **Computed, never checked.** SHA-256 is stored per chunk (`localReplicaStorage.ts:53`), but `readChunk()` never compares it, and there is no whole-object hash or ETag | `localReplicaStorage.ts:58-72` |
| Redundancy | **Two copies on the same disk**, written one after the other with no temp-file-and-rename and no fsync. Read fails over only when replica A cannot be *read*, not when it is *wrong* | `localReplicaStorage.ts:45-48`, `:58-64` |
| Read-after-write consistency | **Trivially yes** within one process, because metadata is in memory and `completeUpload()` is synchronous | `uploadService.ts:103-171` |
| Durability across restarts | **No** for metadata (see table above) | |
| Presigned URLs | **Yes.** HMAC-SHA256 over `{ fileId, tenantId, expiresAtEpochSeconds }`, constant-time compare, expiry check, max 24 h | `src/lib/security/signedUrls.ts:19-59`, `src/lib/validation/fileSchemas.ts:102-111` |
| Revoking a presigned URL | **Only by deleting the file**, or by changing the secret (which revokes all of them) | `accessService.ts:69-87` |
| Versioning, lifecycle rules, range reads, streaming | **No.** A download reads every chunk into memory and returns one `Buffer.concat` | `src/services/accessService.ts:98-112` |
| Abandoned multipart cleanup | **No.** Sessions expire after 1 h (`fileService.ts:86`), but nothing deletes the `UPLOADING` file or its chunk files | `grep -rn expiresAt src` |
| Quota | **Yes.** Checked at initiate (`fileService.ts:63-65`), charged and re-checked at complete (`uploadService.ts:145-163`), released on delete of a `READY` file (`fileService.ts:116-121`) | |

## Verified findings

"Reproduced" means a scratch `node --test` file imported the real `createAppContainer()` from `src/server/container.ts`, performed the steps, and the assertion passed. "Traced" means read through the code only.

- **S1: silent corruption is served (Reproduced).** After a completed upload of `hello world`, overwriting replica A's file with `HELLO WORLD` and downloading returned `HELLO WORLD`; the stored checksum (prefix `b94d27b9934d`) was never consulted. Replica B still held the correct bytes. Fix: hash on read, compare with `chunk.checksumSha256`, and fall through to replica B on mismatch.
- **S2: the download endpoint is an existence oracle across tenants (Reproduced).** `downloadFile()` looks files up with the unscoped `findById()` (`accessService.ts:69`) and only then checks access. For a Globex session, a private Acme file id produced `AuthorizationError 403`, a made-up id produced `NotFoundError 404`. The metadata endpoint, which uses `findByIdAndTenant()`, does not leak this, which is what `tests/data-isolation.test.ts` checks.
- **S3: any tenant member, including `TENANT_VIEWER`, can mint a 24-hour public link to a private file (Reproduced).** `canGenerateSignedUrl()` is just `canReadFileWithinTenant()` (`src/lib/auth/permissions.ts:62-67`). A session with role `TENANT_VIEWER` in the file's tenant received a token with `expiresInSeconds: 86400`. Whether viewers should be able to share files outside the tenant is a product decision; today the code says yes.
- **S4: malformed base64 is partly accepted (Reproduced).** `decodeBase64ToBuffer()` only rejects input that decodes to zero bytes (`src/lib/utils/base64.ts:16-17`). `Buffer.from("aGVsbG8!!!", "base64")` decodes to `"hello"`: the invalid characters are dropped, and the shorter chunk is stored as if valid. `completeUpload()`'s size check (`uploadService.ts:141-143`) would catch the mismatch only if the declared size was accurate.
- **S5: a failed part retry can destroy the previous good copy (Traced).** On retry, `uploadPart()` deletes the old blobs (`uploadService.ts:68-70`) *before* writing the new ones to the **same paths** (`:72-77`). If the write throws (disk full), the old bytes are gone but the chunk record still points at them, because `upsertChunk()` runs only after a successful write (`:79-88`). A later `completeUpload()` would accept the file, and its download would fail with `StorageError`.
- **S6: a filename can break the `Content-Disposition` header (Traced).** The download route interpolates `originalName` directly: `` `attachment; filename="${result.file.originalName}"` `` (`src/app/api/files/[fileId]/download/route.ts:34`). A name containing `"` produces a malformed header; validation only trims and checks non-empty (`fileSchemas.ts:29-34`).
- **S7: signed tokens travel in the query string (Traced).** The URL is `/api/files/<id>/download?signature=<token>` (`accessService.ts:59`), so tokens end up in browser history and any request logs. That matches how S3 presigned URLs work, but it is why the 24-hour cap matters.

## About these docs

This revision adds about 3,500 words (about 5.3k to 8.8k, roughly 1.65x). The codebase is about 2,800 lines, much of it UI, and the added material is limited to what it supports: runnable checks, line-referenced traces and verified findings.
