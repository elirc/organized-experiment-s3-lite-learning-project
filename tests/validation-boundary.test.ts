import test from "node:test";
import assert from "node:assert/strict";
import { ValidationError } from "../src/lib/http/apiErrors.ts";
import { parseInitiateUploadInput } from "../src/lib/validation/fileSchemas.ts";

test("initiate upload validation rejects impossible part counts", () => {
  // Why this matters: bad client payloads should die at the boundary before any repository or storage side effects happen.
  // Production bug caught: malformed upload sessions that later crash completion logic or burn operational time.
  assert.throws(
    () =>
      parseInitiateUploadInput({
        originalName: "tiny.txt",
        mimeType: "text/plain",
        sizeBytes: 2,
        totalParts: 9,
        visibility: "PRIVATE",
        idempotencyKey: "bad-shape"
      }),
    (error) => {
      assert.ok(error instanceof ValidationError);
      assert.equal(error.statusCode, 400);
      return true;
    }
  );
});
