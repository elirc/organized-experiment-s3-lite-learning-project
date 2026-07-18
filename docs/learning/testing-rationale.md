# Testing Rationale

The current test suite is intentionally narrow and high-value. In a storage system, the most expensive bugs are usually security leaks, invalid lifecycle transitions, and boundary validation failures, so those got first priority.

## `viewer cannot initiate an upload session` — `tests/auth-permissions.test.ts`

This test matters because write access is more dangerous than read access in shared storage: it consumes quota, creates state, and can become a path to corruption or abuse. The test drives `src/services/fileService.ts` `initiateUpload()`, which must call `src/lib/auth/guards.ts` `requireCanUpload()` before creating file or session records.

A more thorough production suite would add route-level coverage for the exact JSON response from `src/app/api/files/route.ts`, plus matrix coverage for `TENANT_MEMBER`, `TENANT_ADMIN`, `TENANT_OWNER`, and `PLATFORM_ADMIN`.

## `initiate upload validation rejects impossible part counts` — `tests/validation-boundary.test.ts`

This test matters because malformed upload requests should be rejected before they allocate upload-session state or touch storage. It exercises `src/lib/validation/fileSchemas.ts` `parseInitiateUploadInput()`, specifically the cross-field rule that prevents tiny files from declaring absurdly high part counts.

A more thorough production suite would add many more malformed payload cases: empty strings, oversized signed URL expiry, invalid visibilities, and bad base64 payloads sent to `parseUploadPartInput()`.

## `cannot complete an upload while parts are still missing` — `tests/state-transition.test.ts`

This test matters because `READY` is the integrity boundary for downloads. Once a file reaches `READY`, `src/services/accessService.ts` is allowed to reassemble it and return bytes. If `src/services/uploadService.ts` `completeUpload()` ever stopped checking part continuity and count, the system could serve truncated or corrupted files.

A more thorough production suite would add duplicate-part retries, expired upload sessions, quota exhaustion at completion time, and deletion during an in-progress upload.

## `tenant-scoped file lookup does not reveal another tenant's file` — `tests/data-isolation.test.ts`

This test matters because the repository scope is the real safety net in a multi-tenant system. The test proves that after an Acme file is uploaded and completed, `src/services/fileService.ts` cannot retrieve it for a Globex session because `src/repositories/fileRepository.ts` `findByIdAndTenant()` is correctly scoped.

A more thorough production suite would add route-level tests for anonymous downloads of `PUBLIC` files, rejection of private downloads across tenants, and negative tests around the unscoped `findById()` path in `src/services/accessService.ts`.
