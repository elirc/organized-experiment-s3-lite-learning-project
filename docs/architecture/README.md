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
