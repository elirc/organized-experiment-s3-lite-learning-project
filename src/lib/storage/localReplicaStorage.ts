/*
 * What this file does: Writes chunk data to two replica directories, reads with failover, and deletes chunk blobs.
 * What calls it: src/services/uploadService.ts, src/services/fileService.ts, and src/services/accessService.ts.
 * What it calls: Node fs/path/crypto primitives and src/lib/http/apiErrors.ts.
 * One thing a junior engineer would likely get wrong: Storing both replicas in the same directory and calling that redundancy.
 */

import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FileChunkRecord } from "../../types/storage.ts";
import { StorageError } from "../http/apiErrors.ts";

export interface StoredChunkBlob {
  replicaAPath: string;
  replicaBPath: string;
  checksumSha256: string;
  sizeBytes: number;
}

export class LocalReplicaStorage {
  constructor(private readonly rootDirectory: string) {}

  async writeChunk(
    tenantId: string,
    fileId: string,
    partNumber: number,
    content: Buffer
  ): Promise<StoredChunkBlob> {
    const relativeDirectory = path.join(tenantId, fileId);
    const fileName = `part-${String(partNumber).padStart(6, "0")}.bin`;
    const replicaAPath = path.join(
      this.rootDirectory,
      "replica-a",
      relativeDirectory,
      fileName
    );
    const replicaBPath = path.join(
      this.rootDirectory,
      "replica-b",
      relativeDirectory,
      fileName
    );

    await mkdir(path.dirname(replicaAPath), { recursive: true });
    await mkdir(path.dirname(replicaBPath), { recursive: true });
    await writeFile(replicaAPath, content);
    await writeFile(replicaBPath, content);

    return {
      replicaAPath,
      replicaBPath,
      checksumSha256: createHash("sha256").update(content).digest("hex"),
      sizeBytes: content.length
    };
  }

  async readChunk(chunk: FileChunkRecord): Promise<Buffer> {
    try {
      return await readFile(chunk.replicaAPath);
    } catch {
      try {
        return await readFile(chunk.replicaBPath);
      } catch {
        // ⚠️ SENIOR NOTE: If both replicas are gone, we fail loudly instead of returning partial data.
        // Silent truncation would be worse than a hard download failure.
        throw new StorageError(
          `Chunk ${chunk.id} could not be read from either replica`
        );
      }
    }
  }

  async deleteChunk(chunk: Pick<FileChunkRecord, "replicaAPath" | "replicaBPath">) {
    await Promise.allSettled([
      rm(chunk.replicaAPath, { force: true }),
      rm(chunk.replicaBPath, { force: true })
    ]);
  }
}
