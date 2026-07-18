/*
 * What this file does: Owns multipart upload retries, chunk persistence, and the READY transition.
 * What calls it: API route handlers under src/app/api/uploads/... and tests that validate upload workflows.
 * What it calls: Validation helpers, auth guards, repositories, base64 utilities, and replica storage.
 * One thing a junior engineer would likely get wrong: Marking a file READY after the last part arrives without verifying that every earlier part is actually present.
 */

import { decodeBase64ToBuffer } from "../lib/utils/base64.ts";
import {
  ConflictError,
  ValidationError
} from "../lib/http/apiErrors.ts";
import { requireCanUpload } from "../lib/auth/guards.ts";
import type { LocalReplicaStorage } from "../lib/storage/localReplicaStorage.ts";
import type {
  AuthenticatedSession,
  CompleteUploadInput,
  UploadPartInput
} from "../types/storage.ts";
import type { FileRepository } from "../repositories/fileRepository.ts";
import type { TenantRepository } from "../repositories/tenantRepository.ts";
import type { UploadSessionRepository } from "../repositories/uploadSessionRepository.ts";

interface UploadServiceDependencies {
  fileRepository: FileRepository;
  tenantRepository: TenantRepository;
  uploadSessionRepository: UploadSessionRepository;
  storage: LocalReplicaStorage;
  nextId: (prefix: string) => string;
}

export class UploadService {
  constructor(private readonly dependencies: UploadServiceDependencies) {}

  async uploadPart(
    session: AuthenticatedSession,
    uploadSessionId: string,
    input: UploadPartInput
  ) {
    requireCanUpload(session);

    const uploadSession = this.dependencies.uploadSessionRepository.requireByIdAndTenant(
      uploadSessionId,
      session.activeTenantId
    );
    const file = this.dependencies.fileRepository.requireByIdAndTenant(
      uploadSession.fileId,
      session.activeTenantId
    );

    this.assertUploadSessionIsWritable(uploadSession.status, uploadSession.expiresAt);

    if (input.partNumber > uploadSession.expectedParts) {
      throw new ValidationError("partNumber exceeds expectedParts");
    }

    if (file.status !== "UPLOADING") {
      throw new ConflictError("File is not accepting additional parts");
    }

    const content = decodeBase64ToBuffer(input.contentBase64);
    const existingChunk = this.dependencies.fileRepository.findChunkByPart(
      file.tenantId,
      file.id,
      input.partNumber
    );

    if (existingChunk) {
      await this.dependencies.storage.deleteChunk(existingChunk);
    }

    const storedChunk = await this.dependencies.storage.writeChunk(
      file.tenantId,
      file.id,
      input.partNumber,
      content
    );

    this.dependencies.fileRepository.upsertChunk({
      id: existingChunk?.id ?? this.dependencies.nextId("chunk"),
      tenantId: file.tenantId,
      fileId: file.id,
      partNumber: input.partNumber,
      sizeBytes: storedChunk.sizeBytes,
      checksumSha256: storedChunk.checksumSha256,
      replicaAPath: storedChunk.replicaAPath,
      replicaBPath: storedChunk.replicaBPath
    });

    const uploadedPartCount = this.dependencies.fileRepository.listChunksByFile(
      file.tenantId,
      file.id
    ).length;

    return {
      fileId: file.id,
      uploadedPartCount,
      expectedParts: uploadSession.expectedParts,
      retriedPart: Boolean(existingChunk)
    };
  }

  completeUpload(
    session: AuthenticatedSession,
    uploadSessionId: string,
    input: CompleteUploadInput
  ) {
    requireCanUpload(session);

    const uploadSession = this.dependencies.uploadSessionRepository.requireByIdAndTenant(
      uploadSessionId,
      session.activeTenantId
    );
    const file = this.dependencies.fileRepository.requireByIdAndTenant(
      uploadSession.fileId,
      session.activeTenantId
    );

    this.assertUploadSessionIsWritable(uploadSession.status, uploadSession.expiresAt);

    const chunks = this.dependencies.fileRepository.listChunksByFile(
      file.tenantId,
      file.id
    );

    if (chunks.length !== uploadSession.expectedParts) {
      throw new ConflictError("Upload is incomplete");
    }

    for (const [index, chunk] of chunks.entries()) {
      if (chunk.partNumber !== index + 1) {
        throw new ConflictError("Upload parts must form a contiguous sequence");
      }
    }

    const assembledSize = chunks.reduce(
      (sum, chunk) => sum + chunk.sizeBytes,
      0
    );

    if (assembledSize !== input.expectedTotalSize || assembledSize !== file.sizeBytes) {
      throw new ConflictError("Assembled size does not match the initiated upload");
    }

    const tenant = this.dependencies.tenantRepository.requireById(file.tenantId);

    if (tenant.usageBytes + file.sizeBytes > tenant.storageQuotaBytes) {
      throw new ConflictError("Completing this upload would exceed tenant quota");
    }

    const readyFile = this.dependencies.fileRepository.update(file.id, file.tenantId, {
      status: "READY"
    });
    const completedSession = this.dependencies.uploadSessionRepository.update(
      uploadSession.id,
      uploadSession.tenantId,
      {
        status: "COMPLETED",
        completedAt: new Date()
      }
    );

    this.dependencies.tenantRepository.adjustUsageBytes(file.tenantId, file.sizeBytes);

    // ⚠️ SENIOR NOTE: Quota is charged at completion, not initiation, because partial uploads
    // are cheap to abandon and should not permanently burn quota.
    return {
      file: readyFile,
      uploadSession: completedSession
    };
  }

  private assertUploadSessionIsWritable(
    status: string,
    expiresAt: Date
  ) {
    if (status !== "OPEN") {
      throw new ConflictError("Upload session is no longer open");
    }

    if (expiresAt.getTime() <= Date.now()) {
      throw new ConflictError("Upload session has expired");
    }
  }
}
