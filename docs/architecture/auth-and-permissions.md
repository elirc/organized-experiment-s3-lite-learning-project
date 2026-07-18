# Auth And Permissions

Auth is header-based in this learning scaffold so the interesting architecture stays visible without adding a full auth provider. Session resolution happens in `src/lib/auth/session.ts` inside `resolveSessionFromHeaders()` and `requireSessionFromHeaders()`, which read `x-user-id` and `x-tenant-id`, then look up the user in `src/repositories/userRepository.ts` and the tenant role in `src/repositories/membershipRepository.ts`.

Authorization is centralized in `src/lib/auth/permissions.ts` and `src/lib/auth/guards.ts`. The role ranking is defined near the top of `src/lib/auth/permissions.ts` in `tenantRoleRank`, write access is derived by `canCreateOrUploadFiles()`, delete access is decided by `canDeleteFile()`, and tenant read access is enforced by `canReadFileWithinTenant()`. Services call guard functions rather than open-coding checks:

- `src/services/fileService.ts` calls `requireCanUpload()` inside `initiateUpload()` and `requireFileDeleteAccess()` inside `deleteFile()`.
- `src/services/uploadService.ts` calls `requireCanUpload()` before accepting any chunk or completing an upload.
- `src/services/accessService.ts` calls `requireSignedUrlAccess()` when minting signed URLs and `requireFileReadAccess()` before allowing private downloads without a signature.

Multi-tenancy is first-class because the requirements explicitly call for multi-tenant isolation. Tenant scoping is enforced in two places on purpose:

- Session scope: `src/lib/auth/session.ts` only returns an `AuthenticatedSession` if the user has a membership for the requested `x-tenant-id`.
- Repository scope: `src/repositories/fileRepository.ts` uses tenant-scoped methods like `listByTenant()`, `findByIdAndTenant()`, `listChunksByFile()`, and `findChunkByPart()`. This prevents a service from accidentally querying another tenant's rows even if the caller already has a session.

The one intentional exception is `src/repositories/fileRepository.ts` `findById()`, which is used only in `src/services/accessService.ts` for download flows where the file may be public or accessed by a signed URL. That code immediately applies either signed-token verification in `verifySignedDownloadToken()` or tenant access checks in `requireFileReadAccess()`. A stronger engineer notices that this unscoped lookup is safe only because the file bytes are never returned before those checks run.

Private/public access works like this:

- `PUBLIC` files can be downloaded anonymously through `src/services/accessService.ts` `downloadFile()`.
- `PRIVATE` files require either a tenant session that passes `requireFileReadAccess()` or a valid HMAC token from `src/lib/security/signedUrls.ts`.
- Signed URL creation itself still requires tenant membership via `requireSignedUrlAccess()` in `src/lib/auth/guards.ts`.

If this code moved to a real auth provider, the place to swap would be `src/lib/auth/session.ts`. The permission rules in `src/lib/auth/permissions.ts` and the tenant-scoped repository methods would stay intact.
