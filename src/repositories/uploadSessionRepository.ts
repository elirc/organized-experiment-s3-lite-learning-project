/*
 * What this file does: Persists multipart upload session state and idempotency keys.
 * What calls it: src/services/fileService.ts and src/services/uploadService.ts.
 * What it calls: src/lib/db/inMemoryDatabase.ts and src/lib/http/apiErrors.ts.
 * One thing a junior engineer would likely get wrong: Tracking upload progress on the file row only and losing per-request idempotency semantics.
 */

import type { InMemoryDatabase } from "../lib/db/inMemoryDatabase.ts";
import { NotFoundError } from "../lib/http/apiErrors.ts";
import type { UploadSessionRecord } from "../types/storage.ts";

export class UploadSessionRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  create(
    input: Omit<UploadSessionRecord, "createdAt" | "updatedAt" | "completedAt">
  ): UploadSessionRecord {
    const now = new Date();
    const session: UploadSessionRecord = {
      ...input,
      createdAt: now,
      updatedAt: now,
      completedAt: null
    };

    this.db.uploadSessions.set(session.id, structuredClone(session));
    return structuredClone(session);
  }

  findByIdAndTenant(
    sessionId: string,
    tenantId: string
  ): UploadSessionRecord | null {
    const session = this.db.uploadSessions.get(sessionId);

    if (!session || session.tenantId !== tenantId) {
      return null;
    }

    return structuredClone(session);
  }

  requireByIdAndTenant(sessionId: string, tenantId: string): UploadSessionRecord {
    const session = this.findByIdAndTenant(sessionId, tenantId);

    if (!session) {
      throw new NotFoundError("Upload session not found");
    }

    return session;
  }

  findByIdempotencyKey(
    tenantId: string,
    idempotencyKey: string
  ): UploadSessionRecord | null {
    for (const session of this.db.uploadSessions.values()) {
      if (
        session.tenantId === tenantId &&
        session.idempotencyKey === idempotencyKey
      ) {
        return structuredClone(session);
      }
    }

    return null;
  }

  update(
    sessionId: string,
    tenantId: string,
    patch: Partial<Omit<UploadSessionRecord, "id" | "tenantId" | "createdAt">>
  ): UploadSessionRecord {
    const session = this.db.uploadSessions.get(sessionId);

    if (!session || session.tenantId !== tenantId) {
      throw new NotFoundError("Upload session not found");
    }

    const updated: UploadSessionRecord = {
      ...session,
      ...patch,
      updatedAt: new Date()
    };

    this.db.uploadSessions.set(sessionId, structuredClone(updated));
    return structuredClone(updated);
  }
}
