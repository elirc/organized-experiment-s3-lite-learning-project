import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AuthenticatedSession } from "../src/types/storage.ts";
import { createAppContainer } from "../src/server/container.ts";

export function createTestApp() {
  const storageRoot = mkdtempSync(path.join(os.tmpdir(), "s3-lite-"));
  const app = createAppContainer({
    storageRoot,
    signedUrlSecret: "test-secret"
  });

  return {
    app,
    dispose() {
      rmSync(storageRoot, { recursive: true, force: true });
    }
  };
}

export const aliceSession: AuthenticatedSession = {
  userId: "user_alice",
  email: "alice@acme.test",
  name: "Alice Owner",
  platformRole: "USER",
  activeTenantId: "tenant_acme",
  tenantRole: "TENANT_OWNER"
};

export const victorSession: AuthenticatedSession = {
  userId: "user_victor",
  email: "victor@globex.test",
  name: "Victor Viewer",
  platformRole: "USER",
  activeTenantId: "tenant_globex",
  tenantRole: "TENANT_VIEWER"
};
