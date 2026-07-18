/*
 * What this file does: Encodes and decodes binary chunk payloads at the API boundary.
 * What calls it: Upload services and signed URL helpers.
 * What it calls: Node Buffer primitives only.
 * One thing a junior engineer would likely get wrong: Trusting client-reported byte sizes instead of decoding the payload and measuring the real buffer.
 */

import { ValidationError } from "../http/apiErrors.ts";

export function decodeBase64ToBuffer(contentBase64: string): Buffer {
  try {
    const buffer = Buffer.from(contentBase64, "base64");

    // ⚠️ SENIOR NOTE: Buffer.from() accepts some malformed input, so we reject empty decodes
    // for non-empty strings to avoid silently storing corrupted chunks.
    if (contentBase64.length > 0 && buffer.length === 0) {
      throw new ValidationError("contentBase64 could not be decoded");
    }

    return buffer;
  } catch {
    throw new ValidationError("contentBase64 must be valid base64");
  }
}

export function encodeBufferToBase64(buffer: Buffer): string {
  return buffer.toString("base64");
}
