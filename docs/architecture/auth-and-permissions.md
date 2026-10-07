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

## Verified nuances

1. **"Safe only because the bytes are never returned before those checks run" is true for bytes, not for existence.** The unscoped `findById()` plus a 403 from `requireFileReadAccess()` tells a caller in another tenant that the id exists; an unknown id gets 404. A scratch test against the real container printed `other-tenant file: AuthorizationError 403 | missing file: NotFoundError 404` (finding S2 in `docs/architecture/README.md`). Returning `NotFoundError` from that branch would close it.
2. **`PLATFORM_ADMIN` reads across tenants through the download path, but cannot delete across tenants.** `canReadFileWithinTenant()` returns `true` for platform admins regardless of tenant (`src/lib/auth/permissions.ts:55-57`), and `downloadFile()` looks the file up without a tenant filter (`src/services/accessService.ts:69`). So Pam (seeded as `PLATFORM_ADMIN` with a membership only in `tenant_acme`) can download a private Globex file from an Acme session. `deleteFile()`, by contrast, loads the file with `requireByIdAndTenant()` (`src/services/fileService.ts:93-96`), so the `canDeleteFile()` platform-admin bypass (`permissions.ts:36-38`) only applies inside the active tenant.
3. **Signed-URL creation needs read access, nothing more.** `canGenerateSignedUrl()` returns `canReadFileWithinTenant()` (`permissions.ts:62-67`), so a `TENANT_VIEWER` can mint a 24-hour link (finding S3).
4. **Identity is the `x-user-id` header.** There is no credential. `resolveSessionFromHeaders()` returns a session for any existing user id that has a membership in the claimed tenant (`src/lib/auth/session.ts:36-65`). The header source is case-insensitive for plain objects (`session.ts:29-31`), matching how `Headers` behaves.
5. **A missing membership is reported as 401, not 403** (`session.ts:73-77`), so the API does not reveal whether a user exists in some other tenant. That is the session-level counterpart of finding S2, done correctly here.

## Role matrix (from `src/lib/auth/permissions.ts`)

| Action | VIEWER | MEMBER | ADMIN | OWNER | PLATFORM_ADMIN |
| --- | --- | --- | --- | --- | --- |
| List / read metadata in active tenant | yes | yes | yes | yes | yes |
| Initiate, upload parts, complete | no | yes | yes | yes | only by tenant role (no bypass in `canCreateOrUploadFiles`, `:28-30`) |
| Delete own file | n/a | yes | yes | yes | yes |
| Delete someone else's file | no | no | yes | yes | yes (active tenant only) |
| Mint signed URL | **yes** | yes | yes | yes | yes |
| Download private file without signature | own tenant | own tenant | own tenant | own tenant | **any tenant** |

**Check.** Seeded user Pam is `PLATFORM_ADMIN` with role `TENANT_ADMIN` in Acme (`src/lib/db/demoSeed.ts`). Can she upload to Acme? *Answer:* yes, because her tenant role is `TENANT_ADMIN`, not because she is a platform admin.
