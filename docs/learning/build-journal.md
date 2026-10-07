# Build Journal

## Stage 1 — Project framing
- Built: project structure, stack direction, and domain boundaries.
- Decision: keep the app shaped like a Next.js + Prisma product, but make the backend core runnable without installs.
- Why: the prompt explicitly forbids installs, so the architecture had to stay realistic without depending on setup work.

## Stage 2 — Data model and persistence boundary
- Built: `prisma/schema.prisma`, `src/types/storage.ts`, `src/lib/db/inMemoryDatabase.ts`, `src/repositories/*.ts`
- Decision: separate metadata state from blob storage.
- Why: file listings, auth, tenant scoping, and quotas are easier to reason about when they live in queryable records instead of filesystem metadata.

## Stage 3 — Auth, permissions, and validation
- Built: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/guards.ts`, `src/lib/validation/fileSchemas.ts`
- Decision: centralize role checks and validation boundaries instead of putting them in UI or route files.
- Why: this makes security review possible and keeps routes thin.

## Stage 4 — Storage workflows
- Built: `src/lib/storage/localReplicaStorage.ts`, `src/services/fileService.ts`, `src/services/uploadService.ts`, `src/services/accessService.ts`
- Decision: charge quota on completion, not on initiation.
- Why: abandoned partial uploads should not permanently consume tenant quota, but completed files must.

## Stage 5 — Framework edge
- Built: `src/app/api/...` routes, `src/app/files/page.tsx`, `src/components/storage/*`, `src/hooks/useFiles.ts`
- Decision: keep the UI thin and educational, with real REST routes pointing at the same services the tests use.
- Why: the backend is the learning target, so the frontend should demonstrate boundaries rather than bury them.

## Stage 6 — Tests and docs
- Built: `tests/*.test.ts`, all files in `docs/architecture/`, and all files in `docs/learning/`
- Decision: prioritize tests that catch security and state bugs over broad happy-path coverage.
- Why: those are the regressions that hurt real storage systems the most.

## Major Decision 1 — Where should file bytes and metadata live?
- Why this matters: listing, permissions, quota accounting, and download assembly all depend on how you separate queryable state from blob data.
- Options:
- `Store everything in Postgres`
- Pros: one persistence system; transactions are simpler.
- Cons: bad fit for large blobs; replica storage becomes awkward; retrieval paths get expensive.
- Likely future pain: database bloat and painful I/O scaling.
- `Store everything on disk with JSON manifests`
- Pros: easy to demo; no DB required.
- Cons: querying by tenant/owner/status becomes brittle; authorization review gets harder.
- Likely future pain: ad hoc indexing and race conditions around manifest files.
- `Store metadata in relational records and chunks in blob storage`
- Pros: clean query model, natural place for quotas and statuses, realistic scaling path.
- Cons: cross-system consistency needs care.
- Likely future pain: eventual consistency edges if the systems drift.
- Choice: metadata in repositories plus chunk bytes in `src/lib/storage/localReplicaStorage.ts`
- Why this choice won: it is the most realistic shape for S3-like systems and teaches the cleanest service/repository boundary.
- What junior/mid/senior engineers notice differently:
- Junior: sees two storage systems and worries it is extra complexity.
- Mid: notices the benefit for queries and authorization.
- Senior: focuses on consistency boundaries, delete semantics, and operational repair paths.

## Major Decision 2 — How should signed URLs work?
- Why this matters: download sharing can either become simple and stateless or turn into another lifecycle table to manage.
- Options:
- `Persist signed URL rows in the database`
- Pros: easy revocation and auditing.
- Cons: another table, more cleanup, more read/write traffic.
- Likely future pain: token churn and revocation job complexity.
- `Use stateless HMAC tokens`
- Pros: simple, fast, no extra persistence.
- Cons: revocation is coarse unless you rotate secrets or add versioning.
- Likely future pain: secret rotation strategy becomes important.
- `Require tenant session for every download`
- Pros: simplest security story.
- Cons: does not satisfy the requirement for signed external access.
- Likely future pain: no safe sharing path.
- Choice: stateless HMAC tokens in `src/lib/security/signedUrls.ts`
- Why this choice won: it satisfies the requirement with minimal moving parts and keeps the access control logic visible in one place.
- What junior/mid/senior engineers notice differently:
- Junior: focuses on generating the URL.
- Mid: notices expiry and signature verification.
- Senior: worries about revocation, tenant binding, and key rotation.

## Major Decision 3 — When should tenant quota be charged?
- Why this matters: it changes user experience, retry semantics, and how abandoned uploads affect the system.
- Options:
- `Charge quota at upload initiation`
- Pros: prevents overcommit early.
- Cons: abandoned uploads can strand quota forever unless you build cleanup jobs.
- Likely future pain: support tickets around quota that never comes back.
- `Charge quota per uploaded part`
- Pros: reflects actual temporary storage use.
- Cons: makes retries and deletes more complex; usage changes constantly during uploads.
- Likely future pain: noisy accounting and harder reconciliation.
- `Charge quota when the file becomes READY`
- Pros: simple mental model; partial uploads are cheap to abandon.
- Cons: allows some temporary overcommit risk if many uploads race toward completion.
- Likely future pain: may require reservations in a larger system.
- Choice: check quota at initiation and charge at completion in `src/services/fileService.ts` and `src/services/uploadService.ts`
- Why this choice won: it balances user experience with simple accounting in a learning-friendly design.
- What junior/mid/senior engineers notice differently:
- Junior: sees a clear READY-based billing moment.
- Mid: notices the double-check at completion.
- Senior: thinks about reservation systems and race conditions under concurrency.

## Major Decision 4 — How should the no-install constraint affect the stack?
- Why this matters: the prompt asked for a production-style TypeScript stack but also prohibited installs.
- Options:
- `Ignore the constraint and scaffold a normal Next app only`
- Pros: cleanest conventional stack.
- Cons: nothing meaningful runs here.
- Likely future pain: docs and tests drift away from working code.
- `Abandon the app shell and build a plain Node library only`
- Pros: fully runnable.
- Cons: loses the full-stack product shape the prompt asked for.
- Likely future pain: less useful as a corporate CRUD/web learning project.
- `Keep the Next/React/Prisma shell, but make the backend core dependency-light and executable`
- Pros: realistic structure plus runnable business logic/tests.
- Cons: some framework files are scaffolded rather than executed in this environment.
- Likely future pain: a later setup step is still needed for the real web runtime.
- Choice: hybrid scaffold with executable backend core
- Why this choice won: it best satisfies both the learning goal and the environment constraint.
- What junior/mid/senior engineers notice differently:
- Junior: appreciates having something runnable.
- Mid: notices the seam where Prisma/Next can be swapped in cleanly.
- Senior: sees that the important logic remains framework-agnostic.

## PR Slices

### Slice 1 — Core domain model and persistence seams
- Purpose in one sentence: establish tenant-aware entities and repositories before any route logic exists.
- Novel logic files: `prisma/schema.prisma`, `src/types/storage.ts`, `src/lib/db/inMemoryDatabase.ts`, `src/repositories/fileRepository.ts`, `src/repositories/uploadSessionRepository.ts`, `src/repositories/tenantRepository.ts`
- Reviewer focus:
- `src/repositories/fileRepository.ts` — verify tenant scoping in `listByTenant()` and `findByIdAndTenant()`, plus chunk ordering in `listChunksByFile()`.
- `prisma/schema.prisma` — verify uniqueness on `(fileId, partNumber)` and tenant/file indexes.
- Strong-reviewer flag: a junior reviewer might accept an unscoped `findById()` helper without asking where it is safe to use.

### Slice 2 — Auth, permissions, and validation boundary
- Purpose in one sentence: make auth and input rules explicit before building mutations.
- Novel logic files: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/auth/guards.ts`, `src/lib/validation/fileSchemas.ts`
- Reviewer focus:
- `src/lib/auth/session.ts` — verify that tenant role is derived from membership lookup, not request headers.
- `src/lib/validation/fileSchemas.ts` — verify cross-field invariants in `parseInitiateUploadInput()`.
- Strong-reviewer flag: a junior reviewer might approve role checks in routes instead of insisting on a shared guard layer.

### Slice 3 — Multipart upload workflow and quota accounting
- Purpose in one sentence: implement session initiation, chunk retries, completion, and quota updates.
- Novel logic files: `src/services/fileService.ts`, `src/services/uploadService.ts`, `src/lib/storage/localReplicaStorage.ts`
- Reviewer focus:
- `src/services/uploadService.ts` — verify contiguous-part enforcement and READY transition rules in `completeUpload()`.
- `src/lib/storage/localReplicaStorage.ts` — verify both replicas are written and read fallback is safe.
- `src/services/fileService.ts` — verify delete semantics and usage decrement only for READY files.
- Strong-reviewer flag: a junior reviewer might accept "last part wins" completion without checking missing earlier parts.

### Slice 4 — Signed access and download assembly
- Purpose in one sentence: allow safe external access without weakening private-file protections.
- Novel logic files: `src/lib/security/signedUrls.ts`, `src/services/accessService.ts`, `src/app/api/files/[fileId]/download/route.ts`, `src/app/api/files/[fileId]/signed-url/route.ts`
- Reviewer focus:
- `src/services/accessService.ts` — verify the signed token matches both `fileId` and `tenantId` before returning bytes.
- `src/lib/security/signedUrls.ts` — verify `timingSafeEqual()` and expiry enforcement.
- Strong-reviewer flag: a junior reviewer might approve token verification that checks signature integrity but not file/tenant binding.

### Slice 5 — Framework edge, tests, and learning docs
- Purpose in one sentence: expose the backend through thin routes, add focused tests, and document the real flows.
- Novel logic files: `src/app/api/files/route.ts`, `src/app/api/uploads/[sessionId]/parts/route.ts`, `tests/*.test.ts`, `docs/architecture/*.md`, `docs/learning/*.md`
- Reviewer focus:
- `src/app/api/files/route.ts` — verify it only does session/validation/delegation.
- `tests/data-isolation.test.ts` — verify it truly proves tenant scoping rather than merely happy-path behavior.
- Strong-reviewer flag: a junior reviewer might accept docs that summarize architecture abstractly without naming actual functions and file paths.

## Retrospective: journal vs. code

| Journal statement | Verified status |
| --- | --- |
| Slice 1 reviewer check: "verify uniqueness on `(fileId, partNumber)`" in `prisma/schema.prisma` | Present at line 118, but Prisma is not used at runtime. The in-memory equivalent holds for sequential retries only. |
| Storage reviewer check: "verify both replicas are written and read fallback is safe" | Both are written (sequentially). Fallback is safe against missing files and unsafe against corrupted ones (finding S1). |
| "Keep the Next/React/Prisma shell, but make the backend core dependency-light and executable" | Achieved: the test suite runs with plain Node and no install. |
| Signed URLs chosen to be stateless | Implemented as designed; the trade-off (no per-token revocation) is real and undocumented in the code. |
