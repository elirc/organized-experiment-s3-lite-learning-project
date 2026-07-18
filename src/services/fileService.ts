/*
 * What this file does: Owns file listing, upload initiation, metadata lookup, and deletion rules.
 * What calls it: API route handlers under src/app/api/files and tests that exercise CRUD behavior.
 * What it calls: Repositories, auth guards, and the replica storage adapter.
 * One thing a junior engineer would likely get wrong: Mixing file lifecycle state transitions with raw route code instead of keeping them together in one service.
 */

import type { LocalReplicaStorage } from "../lib/storage/localReplicaStorage.ts";
import {
  ConflictError
} from "../lib/http/apiErrors.ts";
import { requireCanUpload, requireFileDeleteAccess } from "../lib/auth/guards.ts";
import type {
  AuthenticatedSession,
  InitiateUploadInput
} from "../types/storage.ts";
import type { FileRepository } from "../repositories/fileRepository.ts";
import type { TenantRepository } from "../repositories/tenantRepository.ts";
import type { UploadSessionRepository } from "../repositories/uploadSessionRepository.ts";

interface FileServiceDependencies {
  fileRepository: FileRepository;
  tenantRepository: TenantRepository;
  uploadSessionRepository: UploadSessionRepository;
  storage: LocalReplicaStorage;
  nextId: (prefix: string) => string;
}

export class FileService {
  constructor(private readonly dependencies: FileServiceDependencies) {}

  listFiles(session: AuthenticatedSession) {
    return this.dependencies.fileRepository.listByTenant(session.activeTenantId);
  }

  getFileMetadata(session: AuthenticatedSession, fileId: string) {
    return this.dependencies.fileRepository.requireByIdAndTenant(
      fileId,
      session.activeTenantId
    );
  }

  initiateUpload(session: AuthenticatedSession, input: InitiateUploadInput) {
    requireCanUpload(session);

    const tenant = this.dependencies.tenantRepository.requireById(
      session.activeTenantId
    );
    const existing = this.dependencies.uploadSessionRepository.findByIdempotencyKey(
      session.activeTenantId,
      input.idempotencyKey
    );

    if (existing) {
      const file = this.dependencies.fileRepository.requireByIdAndTenant(
        existing.fileId,
        session.activeTenantId
      );

      return { file, uploadSession: existing, reused: true };
    }

    if (tenant.usageBytes + input.sizeBytes > tenant.storageQuotaBytes) {
      throw new ConflictError("Upload would exceed the tenant storage quota");
    }

    const file = this.dependencies.fileRepository.create({
      id: this.dependencies.nextId("file"),
      tenantId: session.activeTenantId,
      ownerUserId: session.userId,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      totalParts: input.totalParts,
      visibility: input.visibility,
      status: "UPLOADING"
    });
    const uploadSession = this.dependencies.uploadSessionRepository.create({
      id: this.dependencies.nextId("upload"),
      tenantId: session.activeTenantId,
      fileId: file.id,
      initiatedById: session.userId,
      idempotencyKey: input.idempotencyKey,
      expectedParts: input.totalParts,
      status: "OPEN",
      expiresAt: new Date(Date.now() + 60 * 60 * 1000)
    });

    return { file, uploadSession, reused: false };
  }

  async deleteFile(session: AuthenticatedSession, fileId: string) {
    const file = this.dependencies.fileRepository.requireByIdAndTenant(
      fileId,
      session.activeTenantId
    );

    requireFileDeleteAccess(session, file);

    if (file.status === "DELETED") {
      return file;
    }

    const chunks = this.dependencies.fileRepository.listChunksByFile(
      file.tenantId,
      file.id
    );
    await Promise.all(chunks.map((chunk) => this.dependencies.storage.deleteChunk(chunk)));
    this.dependencies.fileRepository.deleteChunksByFile(file.tenantId, file.id);

    const deletedFile = this.dependencies.fileRepository.update(file.id, file.tenantId, {
      status: "DELETED",
      deletedAt: new Date()
    });

    if (file.status === "READY") {
      this.dependencies.tenantRepository.adjustUsageBytes(
        file.tenantId,
        -file.sizeBytes
      );
    }

    // ⚠️ SENIOR NOTE: Usage is decremented only for READY files so abandoned uploads
    // do not consume quota forever.
    return deletedFile;
  }
}
