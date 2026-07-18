/*
 * What this file does: Enforces the API validation boundary for upload initiation, part uploads, and signed URL creation.
 * What calls it: Next.js route handlers before they call the service layer, plus tests that protect the boundary.
 * What it calls: src/lib/http/apiErrors.ts and src/types/storage.ts.
 * One thing a junior engineer would likely get wrong: Validating only presence and forgetting cross-field rules like totalParts needing to match file size expectations.
 */

import {
  ValidationError
} from "../http/apiErrors.ts";
import type {
  CompleteUploadInput,
  CreateSignedUrlInput,
  FileVisibility,
  InitiateUploadInput,
  UploadPartInput
} from "../../types/storage.ts";

const validVisibilities = new Set<FileVisibility>(["PRIVATE", "PUBLIC"]);

function readObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("Request body must be an object");
  }

  return input as Record<string, unknown>;
}

function readString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} must be a non-empty string`);
  }

  return value.trim();
}

function readPositiveInteger(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value <= 0
  ) {
    throw new ValidationError(`${field} must be a positive integer`);
  }

  return value;
}

export function parseInitiateUploadInput(input: unknown): InitiateUploadInput {
  const body = readObject(input);
  const originalName = readString(body.originalName, "originalName");
  const mimeType = readString(body.mimeType, "mimeType");
  const sizeBytes = readPositiveInteger(body.sizeBytes, "sizeBytes");
  const totalParts = readPositiveInteger(body.totalParts, "totalParts");
  const visibility = readString(body.visibility, "visibility") as FileVisibility;
  const idempotencyKey = readString(body.idempotencyKey, "idempotencyKey");

  if (!validVisibilities.has(visibility)) {
    throw new ValidationError("visibility must be PRIVATE or PUBLIC");
  }

  // ⚠️ SENIOR NOTE: Small files should not arrive with huge declared part counts.
  // This catches inefficient or malicious clients before we allocate session state.
  if (totalParts > sizeBytes && sizeBytes > 1) {
    throw new ValidationError("totalParts cannot exceed sizeBytes for small files");
  }

  return {
    originalName,
    mimeType,
    sizeBytes,
    totalParts,
    visibility,
    idempotencyKey
  };
}

export function parseUploadPartInput(input: unknown): UploadPartInput {
  const body = readObject(input);

  return {
    partNumber: readPositiveInteger(body.partNumber, "partNumber"),
    contentBase64: readString(body.contentBase64, "contentBase64")
  };
}

export function parseCompleteUploadInput(input: unknown): CompleteUploadInput {
  const body = readObject(input);

  return {
    expectedTotalSize: readPositiveInteger(
      body.expectedTotalSize,
      "expectedTotalSize"
    )
  };
}

export function parseCreateSignedUrlInput(
  input: unknown
): CreateSignedUrlInput {
  const body = readObject(input);
  const expiresInSeconds = readPositiveInteger(
    body.expiresInSeconds,
    "expiresInSeconds"
  );

  if (expiresInSeconds > 60 * 60 * 24) {
    throw new ValidationError("expiresInSeconds cannot exceed 86400");
  }

  return { expiresInSeconds };
}
