# Request Lifecycle

Request: List files for the active tenant
1. `src/app/api/files/route.ts` — `GET()` resolves the caller with `getRequiredSession()`.
2. `src/lib/http/routeContext.ts` — `getRequiredSession()` calls `requireSessionFromHeaders()` using the shared app container.
3. `src/lib/auth/session.ts` — `requireSessionFromHeaders()` resolves the user and tenant membership, returning an `AuthenticatedSession`.
4. `src/services/fileService.ts` — `listFiles()` accepts the tenant-scoped session and delegates to the repository.
5. `src/repositories/fileRepository.ts` — `listByTenant()` filters by `tenantId` and excludes `DELETED` files.
6. Returns `200` with `{ data: FileListItem[] }`

Request: Initiate a multipart upload
1. `src/app/api/files/route.ts` — `POST()` reads JSON and resolves the caller.
2. `src/lib/validation/fileSchemas.ts` — `parseInitiateUploadInput()` validates `originalName`, `sizeBytes`, `totalParts`, `visibility`, and `idempotencyKey`.
3. `src/services/fileService.ts` — `initiateUpload()` calls `requireCanUpload()`, checks quota, applies idempotency, creates the file row, and creates the upload session.
4. `src/repositories/uploadSessionRepository.ts` — `findByIdempotencyKey()` prevents duplicate session creation for the same tenant request.
5. `src/repositories/fileRepository.ts` — `create()` stores the `UPLOADING` file metadata.
6. `src/repositories/uploadSessionRepository.ts` — `create()` stores the `OPEN` upload session.
7. Returns `201` with `{ data: { file, uploadSession, reused } }`

Request: Upload one part and retry safely
1. `src/app/api/uploads/[sessionId]/parts/route.ts` — `PUT()` resolves session and validates the part payload.
2. `src/lib/validation/fileSchemas.ts` — `parseUploadPartInput()` validates `partNumber` and `contentBase64`.
3. `src/services/uploadService.ts` — `uploadPart()` verifies the session is writable, decodes base64, and checks whether this part already exists.
4. `src/repositories/fileRepository.ts` — `findChunkByPart()` looks for an existing part in the same tenant/file scope.
5. `src/lib/storage/localReplicaStorage.ts` — `deleteChunk()` removes old replica blobs on retry, then `writeChunk()` writes the new bytes to both replicas.
6. `src/repositories/fileRepository.ts` — `upsertChunk()` stores the new chunk metadata and checksum.
7. Returns `200` with `{ data: { fileId, uploadedPartCount, expectedParts, retriedPart } }`

Request: Download a file with a signed URL
1. `src/app/api/files/[fileId]/download/route.ts` — `GET()` reads the optional `signature` query param and optional session headers.
2. `src/services/accessService.ts` — `downloadFile()` loads the file, verifies it is `READY`, and checks either file visibility, tenant session access, or signed-token validity.
3. `src/lib/security/signedUrls.ts` — `verifySignedDownloadToken()` verifies HMAC integrity and expiration.
4. `src/repositories/fileRepository.ts` — `listChunksByFile()` loads the file's parts in order.
5. `src/lib/storage/localReplicaStorage.ts` — `readChunk()` reads each part from replica A and fails over to replica B if needed.
6. `src/services/accessService.ts` — `downloadFile()` concatenates buffers in part order.
7. Returns `200` with the file bytes and `content-type` / `content-disposition` headers.

Request: Reject a viewer trying to create an upload
1. `src/app/api/files/route.ts` — `POST()` resolves the tenant-scoped session.
2. `src/lib/validation/fileSchemas.ts` — `parseInitiateUploadInput()` accepts the payload shape.
3. `src/services/fileService.ts` — `initiateUpload()` calls `requireCanUpload()`.
4. `src/lib/auth/guards.ts` — `requireCanUpload()` throws because `TENANT_VIEWER` cannot write.
5. `src/lib/http/apiErrors.ts` — the thrown `AuthorizationError` carries status `403`.
6. `src/lib/http/routeContext.ts` — `handleRouteError()` converts the error into a JSON response.
7. Returns `403` with `{ error: "FORBIDDEN", message: "Your tenant role cannot upload files" }`

## Download request with line numbers

`GET /api/files/{fileId}/download[?signature=...]`

1. `src/app/api/files/[fileId]/download/route.ts` — `getOptionalSession(request)` (a missing session is allowed), read `signature` from the query string.
2. `src/services/accessService.ts:69-73` — `findById()` with **no tenant filter**; anything not `READY` → 404.
3. Branch (`:75-96`):
   - signature present → `verifySignedDownloadToken()` (`src/lib/security/signedUrls.ts:29-59`): split on `.`, HMAC-SHA256 the decoded body, length check plus `timingSafeEqual`, then `JSON.parse`, then expiry. Then the payload's `fileId` **and** `tenantId` must match the file.
   - no signature and `PUBLIC` → allowed anonymously.
   - otherwise a session is required, then `requireFileReadAccess()` (403 if the tenant differs).
4. `:98-105` — list chunks (sorted by `partNumber` in `src/repositories/fileRepository.ts:103`) and read them all in parallel; each read tries replica A, then B.
5. `:111` — `Buffer.concat` of every chunk; the whole file is in memory.
6. Route responds with `content-type` from the client-declared `mimeType`, `content-length`, and `content-disposition: attachment` (`route.ts:31-35`). `attachment` stops browsers rendering an uploaded HTML file inline, which matters because `mimeType` is whatever the uploader said.

**Order of checks matters.** The HMAC is verified *before* `JSON.parse`, so an attacker cannot feed arbitrary JSON to the parser without the secret; and the signature is checked before any blob is read.

## What a failure leaves behind

| Failure | Left behind | Recovered? |
| --- | --- | --- |
| Replica B write throws during `writeChunk()` | Replica A file written; no chunk row | The client retries the part; the orphaned A file is overwritten (same path) |
| Process restarts mid-upload | Chunk files on disk; no metadata | No. Files and sessions are gone from memory |
| Part retry where the new write throws | Old blobs deleted, old chunk row still points at them (finding S5) | No |
| Session expires before `completeUpload()` | `UPLOADING` file plus chunk files | No cleanup job exists |
| `deleteFile()` when a blob delete fails | `Promise.allSettled` swallows the error (`src/lib/storage/localReplicaStorage.ts:74-79`); rows are removed anyway | The blob is orphaned silently |

