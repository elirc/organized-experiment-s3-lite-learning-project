import test from "node:test";
import assert from "node:assert/strict";
import { NotFoundError } from "../src/lib/http/apiErrors.ts";
import { createTestApp, aliceSession, victorSession } from "./helpers.ts";

test("tenant-scoped file lookup does not reveal another tenant's file", async () => {
  // Why this matters: tenant isolation is the main security boundary in a shared storage system.
  // Production bug caught: cross-tenant metadata leaks caused by forgetting tenantId in repository queries.
  const { app, dispose } = createTestApp();

  try {
    const initiated = app.services.fileService.initiateUpload(aliceSession, {
      originalName: "cross-tenant.txt",
      mimeType: "text/plain",
      sizeBytes: 11,
      totalParts: 2,
      visibility: "PRIVATE",
      idempotencyKey: "tenant-scope"
    });

    await app.services.uploadService.uploadPart(
      aliceSession,
      initiated.uploadSession.id,
      {
        partNumber: 1,
        contentBase64: Buffer.from("hello ").toString("base64")
      }
    );
    await app.services.uploadService.uploadPart(
      aliceSession,
      initiated.uploadSession.id,
      {
        partNumber: 2,
        contentBase64: Buffer.from("world").toString("base64")
      }
    );
    app.services.uploadService.completeUpload(aliceSession, initiated.uploadSession.id, {
      expectedTotalSize: 11
    });

    assert.throws(
      () => app.services.fileService.getFileMetadata(victorSession, initiated.file.id),
      (error) => {
        assert.ok(error instanceof NotFoundError);
        assert.equal(error.statusCode, 404);
        return true;
      }
    );
  } finally {
    dispose();
  }
});
