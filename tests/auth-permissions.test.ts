import test from "node:test";
import assert from "node:assert/strict";
import { AuthorizationError } from "../src/lib/http/apiErrors.ts";
import { createTestApp, victorSession } from "./helpers.ts";

test("viewer cannot initiate an upload session", () => {
  // Why this matters: a read-only tenant role must not be able to consume storage or create write-side state.
  // Production bug caught: relying on UI-only permissions and accidentally granting write access through the API.
  const { app, dispose } = createTestApp();

  try {
    assert.throws(
      () =>
        app.services.fileService.initiateUpload(victorSession, {
          originalName: "secret.txt",
          mimeType: "text/plain",
          sizeBytes: 5,
          totalParts: 1,
          visibility: "PRIVATE",
          idempotencyKey: "viewer-blocked"
        }),
      (error) => {
        assert.ok(error instanceof AuthorizationError);
        assert.equal(error.statusCode, 403);
        return true;
      }
    );
  } finally {
    dispose();
  }
});
