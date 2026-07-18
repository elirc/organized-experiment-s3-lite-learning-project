/*
 * What this file does: Creates and verifies tamper-resistant signed download tokens.
 * What calls it: src/services/accessService.ts and the signed URL route handler.
 * What it calls: Node's crypto module.
 * One thing a junior engineer would likely get wrong: Signing only the fileId and forgetting to bind the token to a tenant and expiration timestamp.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import type { SignedAccessPayload } from "../../types/storage.ts";

function toBase64Url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

function fromBase64Url(value: string): Buffer {
  return Buffer.from(value, "base64url");
}

export function createSignedDownloadToken(
  payload: SignedAccessPayload,
  secret: string
): string {
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", secret).update(body).digest();

  return `${toBase64Url(body)}.${toBase64Url(signature)}`;
}

export function verifySignedDownloadToken(
  token: string,
  secret: string
): SignedAccessPayload | null {
  const [encodedBody, encodedSignature] = token.split(".");

  if (!encodedBody || !encodedSignature) {
    return null;
  }

  const bodyBuffer = fromBase64Url(encodedBody);
  const providedSignature = fromBase64Url(encodedSignature);
  const expectedSignature = createHmac("sha256", secret)
    .update(bodyBuffer)
    .digest();

  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    return null;
  }

  const payload = JSON.parse(bodyBuffer.toString("utf8")) as SignedAccessPayload;

  if (payload.expiresAtEpochSeconds <= Math.floor(Date.now() / 1000)) {
    return null;
  }

  return payload;
}
