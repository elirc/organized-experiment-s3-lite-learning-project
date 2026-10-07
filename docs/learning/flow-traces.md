# Flow Traces

## Flow: Tenant file list
1. `src/components/storage/StorageDashboard.tsx` — render path uses `useFiles()`
2. `src/hooks/useFiles.ts` — `useFiles()` issues `GET /api/files` with demo tenant headers
3. `src/app/api/files/route.ts` — `GET()`
4. `src/lib/http/routeContext.ts` — `getRequiredSession()`
5. `src/lib/auth/session.ts` — `requireSessionFromHeaders()`
6. `src/repositories/userRepository.ts` — `findById()`
7. `src/repositories/membershipRepository.ts` — `findByTenantAndUser()`
8. `src/services/fileService.ts` — `listFiles()`
9. `src/repositories/fileRepository.ts` — `listByTenant()`
10. Returns `{ data: FileListItem[] }`

## Flow: Initiate multipart upload
1. External client — `POST /api/files`
2. `src/app/api/files/route.ts` — `POST()`
3. `src/lib/http/routeContext.ts` — `getRequiredSession()`
4. `src/lib/auth/session.ts` — `requireSessionFromHeaders()`
5. `src/lib/validation/fileSchemas.ts` — `parseInitiateUploadInput()`
6. `src/services/fileService.ts` — `initiateUpload()`
7. `src/lib/auth/guards.ts` — `requireCanUpload()`
8. `src/repositories/tenantRepository.ts` — `requireById()`
9. `src/repositories/uploadSessionRepository.ts` — `findByIdempotencyKey()`
10. `src/repositories/fileRepository.ts` — `create()`
11. `src/repositories/uploadSessionRepository.ts` — `create()`
12. Returns `{ data: { file, uploadSession, reused } }`

## Flow: Retry one uploaded chunk
1. External client — `PUT /api/uploads/[sessionId]/parts`
2. `src/app/api/uploads/[sessionId]/parts/route.ts` — `PUT()`
3. `src/lib/validation/fileSchemas.ts` — `parseUploadPartInput()`
4. `src/services/uploadService.ts` — `uploadPart()`
5. `src/repositories/uploadSessionRepository.ts` — `requireByIdAndTenant()`
6. `src/repositories/fileRepository.ts` — `requireByIdAndTenant()`
7. `src/lib/utils/base64.ts` — `decodeBase64ToBuffer()`
8. `src/repositories/fileRepository.ts` — `findChunkByPart()`
9. `src/lib/storage/localReplicaStorage.ts` — `deleteChunk()` for retry, then `writeChunk()`
10. `src/repositories/fileRepository.ts` — `upsertChunk()`
11. `src/repositories/fileRepository.ts` — `listChunksByFile()`
12. Returns `{ data: { fileId, uploadedPartCount, expectedParts, retriedPart } }`

## Flow: Complete upload and charge quota
1. External client — `POST /api/uploads/[sessionId]/complete`
2. `src/app/api/uploads/[sessionId]/complete/route.ts` — `POST()`
3. `src/lib/validation/fileSchemas.ts` — `parseCompleteUploadInput()`
4. `src/services/uploadService.ts` — `completeUpload()`
5. `src/repositories/uploadSessionRepository.ts` — `requireByIdAndTenant()`
6. `src/repositories/fileRepository.ts` — `requireByIdAndTenant()`
7. `src/repositories/fileRepository.ts` — `listChunksByFile()`
8. `src/repositories/tenantRepository.ts` — `requireById()`
9. `src/repositories/fileRepository.ts` — `update()` sets `READY`
10. `src/repositories/uploadSessionRepository.ts` — `update()` sets `COMPLETED`
11. `src/repositories/tenantRepository.ts` — `adjustUsageBytes()`
12. Returns `{ data: { file, uploadSession } }`

## Flow: Permission rejection for viewer upload
1. External client — `POST /api/files`
2. `src/app/api/files/route.ts` — `POST()`
3. `src/lib/validation/fileSchemas.ts` — `parseInitiateUploadInput()`
4. `src/services/fileService.ts` — `initiateUpload()`
5. `src/lib/auth/guards.ts` — `requireCanUpload()` throws `AuthorizationError`
6. `src/lib/http/apiErrors.ts` — `toErrorResponse()`
7. `src/lib/http/routeContext.ts` — `handleRouteError()`
8. Returns `403`

## Flow: Signed URL download for a private file
1. External client — `POST /api/files/[fileId]/signed-url`
2. `src/app/api/files/[fileId]/signed-url/route.ts` — `POST()`
3. `src/lib/validation/fileSchemas.ts` — `parseCreateSignedUrlInput()`
4. `src/services/accessService.ts` — `createSignedUrl()`
5. `src/repositories/fileRepository.ts` — `requireByIdAndTenant()`
6. `src/lib/auth/guards.ts` — `requireSignedUrlAccess()`
7. `src/lib/security/signedUrls.ts` — `createSignedDownloadToken()`
8. Returns signed URL
9. External client — `GET /api/files/[fileId]/download?signature=...`
10. `src/app/api/files/[fileId]/download/route.ts` — `GET()`
11. `src/services/accessService.ts` — `downloadFile()`
12. `src/lib/security/signedUrls.ts` — `verifySignedDownloadToken()`
13. `src/repositories/fileRepository.ts` — `listChunksByFile()`
14. `src/lib/storage/localReplicaStorage.ts` — `readChunk()`
15. Returns file bytes

## Debugging scenarios

**"Download returns a 500 'could not be read from either replica'."**
1. That message comes from `readChunk()` (`src/lib/storage/localReplicaStorage.ts:67-69`) and becomes a 500 `STORAGE_ERROR` (`src/lib/http/apiErrors.ts:48-52`).
2. Check both paths stored on the chunk record (`replicaAPath`, `replicaBPath`). If both are missing, look for a part retry that failed half-way (finding S5) or files removed outside the app.
3. If the server restarted since the upload, the file would not be found at all (404), because metadata is in memory.

**"Complete says 'Upload parts must form a contiguous sequence'."**
Parts must be exactly `1..N` (`src/services/uploadService.ts:130-134`). Part numbers above `expectedParts` are rejected at upload time (`:53-55`), so a gap means a part was never sent. Compare `uploadedPartCount` in each part response with `expectedParts`.

**"Complete says 'Assembled size does not match'."**
Either the client sent a different `expectedTotalSize`, or a part decoded shorter than intended. Remember that `decodeBase64ToBuffer()` silently drops invalid characters (finding S4): a part with stray characters is stored short without an error.

**"A teammate in another tenant says they can tell my file ids are real."**
Finding S2: the download endpoint returns 403 for real ids in other tenants and 404 for unknown ids.

**"The demo lost all my files."**
Expected after any server restart or hot reload that re-imports `src/server/demoApp.ts`: metadata lives in `Map`s. The chunk files under `storage/` are still on disk but unreferenced.
