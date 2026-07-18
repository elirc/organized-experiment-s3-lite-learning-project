/*
 * What this file does: Owns all file and chunk persistence operations, including tenant-scoped queries and part upserts.
 * What calls it: src/services/fileService.ts, src/services/uploadService.ts, and src/services/accessService.ts.
 * What it calls: src/lib/db/inMemoryDatabase.ts and src/lib/http/apiErrors.ts.
 * One thing a junior engineer would likely get wrong: Adding an unscoped list/find helper and accidentally turning a single-tenant bug into a cross-tenant data leak.
 */

import type { InMemoryDatabase } from "../lib/db/inMemoryDatabase.ts";
import { NotFoundError } from "../lib/http/apiErrors.ts";
import type {
  FileChunkRecord,
  FileListItem,
  StoredFileRecord
} from "../types/storage.ts";

export class FileRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  listByTenant(tenantId: string): FileListItem[] {
    return Array.from(this.db.files.values())
      .filter((file) => {
        // Tenant scoping is mandatory here because this is the main list query used by the UI and API.
        return file.tenantId === tenantId && file.status !== "DELETED";
      })
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .map((file) => ({
        id: file.id,
        tenantId: file.tenantId,
        originalName: file.originalName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        visibility: file.visibility,
        status: file.status,
        ownerUserId: file.ownerUserId,
        createdAt: file.createdAt
      }));
  }

  create(
    input: Omit<StoredFileRecord, "createdAt" | "updatedAt" | "deletedAt">
  ): StoredFileRecord {
    const now = new Date();
    const file: StoredFileRecord = {
      ...input,
      createdAt: now,
      updatedAt: now,
      deletedAt: null
    };

    this.db.files.set(file.id, structuredClone(file));
    return structuredClone(file);
  }

  findByIdAndTenant(fileId: string, tenantId: string): StoredFileRecord | null {
    const file = this.db.files.get(fileId);

    if (!file || file.tenantId !== tenantId) {
      return null;
    }

    return structuredClone(file);
  }

  findById(fileId: string): StoredFileRecord | null {
    const file = this.db.files.get(fileId);
    return file ? structuredClone(file) : null;
  }

  requireByIdAndTenant(fileId: string, tenantId: string): StoredFileRecord {
    const file = this.findByIdAndTenant(fileId, tenantId);

    if (!file) {
      throw new NotFoundError("File not found");
    }

    return file;
  }

  update(
    fileId: string,
    tenantId: string,
    patch: Partial<Omit<StoredFileRecord, "id" | "tenantId" | "createdAt">>
  ): StoredFileRecord {
    const file = this.db.files.get(fileId);

    if (!file || file.tenantId !== tenantId) {
      throw new NotFoundError("File not found");
    }

    const updated: StoredFileRecord = {
      ...file,
      ...patch,
      updatedAt: new Date()
    };

    this.db.files.set(fileId, structuredClone(updated));
    return structuredClone(updated);
  }

  listChunksByFile(tenantId: string, fileId: string): FileChunkRecord[] {
    return Array.from(this.db.fileChunks.values())
      .filter((chunk) => chunk.tenantId === tenantId && chunk.fileId === fileId)
      .sort((left, right) => left.partNumber - right.partNumber)
      .map((chunk) => structuredClone(chunk));
  }

  findChunkByPart(
    tenantId: string,
    fileId: string,
    partNumber: number
  ): FileChunkRecord | null {
    for (const chunk of this.db.fileChunks.values()) {
      if (
        chunk.tenantId === tenantId &&
        chunk.fileId === fileId &&
        chunk.partNumber === partNumber
      ) {
        return structuredClone(chunk);
      }
    }

    return null;
  }

  upsertChunk(
    chunk: Omit<FileChunkRecord, "createdAt" | "updatedAt">
  ): FileChunkRecord {
    const now = new Date();

    for (const [chunkId, existing] of this.db.fileChunks.entries()) {
      if (
        existing.tenantId === chunk.tenantId &&
        existing.fileId === chunk.fileId &&
        existing.partNumber === chunk.partNumber
      ) {
        const updated: FileChunkRecord = {
          ...existing,
          ...chunk,
          updatedAt: now
        };

        this.db.fileChunks.set(chunkId, structuredClone(updated));
        return structuredClone(updated);
      }
    }

    const created: FileChunkRecord = {
      ...chunk,
      createdAt: now,
      updatedAt: now
    };

    this.db.fileChunks.set(created.id, structuredClone(created));
    return structuredClone(created);
  }

  deleteChunksByFile(tenantId: string, fileId: string): FileChunkRecord[] {
    const deleted: FileChunkRecord[] = [];

    for (const [chunkId, chunk] of this.db.fileChunks.entries()) {
      if (chunk.tenantId === tenantId && chunk.fileId === fileId) {
        deleted.push(structuredClone(chunk));
        this.db.fileChunks.delete(chunkId);
      }
    }

    return deleted.sort((left, right) => left.partNumber - right.partNumber);
  }
}
