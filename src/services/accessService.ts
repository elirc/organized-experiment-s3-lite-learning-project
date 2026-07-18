/*
 * What this file does: Owns signed URL creation and secure file download assembly.
 * What calls it: Download and signed URL API routes plus tests covering access control.
 * What it calls: Auth guards, signed URL helpers, repositories, and replica storage.
 * One thing a junior engineer would likely get wrong: Checking file visibility but forgetting to verify that a signed token still matches the tenant and file being requested.
 */

import { ConflictError, NotFoundError } from "../lib/http/apiErrors.ts";
import type { LocalReplicaStorage } from "../lib/storage/localReplicaStorage.ts";
import {
  createSignedDownloadToken,
  verifySignedDownloadToken
} from "../lib/security/signedUrls.ts";
import { requireFileReadAccess, requireSignedUrlAccess } from "../lib/auth/guards.ts";
import type {
  AuthenticatedSession,
  CreateSignedUrlInput
} from "../types/storage.ts";
import type { FileRepository } from "../repositories/fileRepository.ts";

interface AccessServiceDependencies {
  fileRepository: FileRepository;
  storage: LocalReplicaStorage;
  signedUrlSecret: string;
}

export class AccessService {
  constructor(private readonly dependencies: AccessServiceDependencies) {}

  createSignedUrl(
    session: AuthenticatedSession,
    fileId: string,
    input: CreateSignedUrlInput
  ) {
    const file = this.dependencies.fileRepository.requireByIdAndTenant(
      fileId,
      session.activeTenantId
    );

    requireSignedUrlAccess(session, file);

    if (file.status !== "READY") {
      throw new ConflictError("Only READY files can receive signed URLs");
    }

    const expiresAtEpochSeconds =
      Math.floor(Date.now() / 1000) + input.expiresInSeconds;
    const token = createSignedDownloadToken(
      {
        fileId: file.id,
        tenantId: file.tenantId,
        expiresAtEpochSeconds
      },
      this.dependencies.signedUrlSecret
    );

    return {
      token,
      url: `/api/files/${file.id}/download?signature=${token}`,
      expiresAtEpochSeconds
    };
  }

  async downloadFile(input: {
    fileId: string;
    session?: AuthenticatedSession | null;
    signature?: string | null;
  }) {
    const file = this.dependencies.fileRepository.findById(input.fileId);

    if (!file || file.status !== "READY") {
      throw new NotFoundError("READY file not found");
    }

    if (input.signature) {
      const payload = verifySignedDownloadToken(
        input.signature,
        this.dependencies.signedUrlSecret
      );

      if (
        !payload ||
        payload.fileId !== file.id ||
        payload.tenantId !== file.tenantId
      ) {
        throw new NotFoundError("Signed URL is invalid or expired");
      }
    } else if (file.visibility === "PUBLIC") {
      // Public files may be downloaded anonymously.
    } else {
      if (!input.session) {
        throw new NotFoundError("Private file requires a signed URL or tenant session");
      }

      requireFileReadAccess(input.session, file);
    }

    const chunks = this.dependencies.fileRepository.listChunksByFile(
      file.tenantId,
      file.id
    );

    const buffers = await Promise.all(
      chunks.map((chunk) => this.dependencies.storage.readChunk(chunk))
    );

    // ⚠️ SENIOR NOTE: Reassembly depends on repository-side sorting by partNumber.
    // If the repository ever stops sorting, downloads will corrupt silently.
    return {
      file,
      buffer: Buffer.concat(buffers)
    };
  }
}
