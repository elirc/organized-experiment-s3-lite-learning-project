import test from "node:test";
import assert from "node:assert/strict";
import { ConflictError } from "../src/lib/http/apiErrors.ts";
import { createTestApp, aliceSession } from "./helpers.ts";

test("cannot complete an upload while parts are still missing", async () => {
  // Why this matters: READY is a data-integrity state, not just a UI label.
  // Production bug caught: corrupt downloads caused by promoting incomplete multipart uploads.
  const { app, dispose } = createTestApp();

  try {
    const initiated = app.services.fileService.initiateUpload(aliceSession, {
      originalName: "report.txt",
      mimeType: "text/plain",
      sizeBytes: 11,
      totalParts: 2,
      visibility: "PRIVATE",
      idempotencyKey: "missing-part"
    });

    await app.services.uploadService.uploadPart(
      aliceSession,
      initiated.uploadSession.id,
      {
        partNumber: 1,
        contentBase64: Buffer.from("hello ").toString("base64")
      }
    );

    assert.throws(
      () =>
        app.services.uploadService.completeUpload(aliceSession, initiated.uploadSession.id, {
          expectedTotalSize: 11
        }),
      (error) => {
        assert.ok(error instanceof ConflictError);
        assert.equal(error.statusCode, 409);
        return true;
      }
    );
  } finally {
    dispose();
  }
});
