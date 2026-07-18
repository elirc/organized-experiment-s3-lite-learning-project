/*
 * What this file does: Creates deterministic demo users, tenants, and memberships so the routes and tests have realistic actors.
 * What calls it: src/server/container.ts when creating the default app container.
 * What it calls: src/lib/db/inMemoryDatabase.ts types only.
 * One thing a junior engineer would likely get wrong: Seeding only one tenant, which hides cross-tenant authorization bugs.
 */

import type { DatabaseSeed } from "./inMemoryDatabase.ts";

export function createDemoSeed(): DatabaseSeed {
  const now = new Date("2026-04-13T09:00:00.000Z");

  return {
    tenants: [
      {
        id: "tenant_acme",
        name: "Acme Logistics",
        slug: "acme-logistics",
        storageQuotaBytes: 10_000_000,
        usageBytes: 0,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "tenant_globex",
        name: "Globex Research",
        slug: "globex-research",
        storageQuotaBytes: 5_000_000,
        usageBytes: 0,
        createdAt: now,
        updatedAt: now
      }
    ],
    users: [
      {
        id: "user_alice",
        email: "alice@acme.test",
        name: "Alice Owner",
        platformRole: "USER",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "user_bob",
        email: "bob@acme.test",
        name: "Bob Admin",
        platformRole: "USER",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "user_pam",
        email: "pam@platform.test",
        name: "Pam Platform",
        platformRole: "PLATFORM_ADMIN",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "user_victor",
        email: "victor@globex.test",
        name: "Victor Viewer",
        platformRole: "USER",
        createdAt: now,
        updatedAt: now
      }
    ],
    memberships: [
      {
        id: "membership_alice_acme",
        tenantId: "tenant_acme",
        userId: "user_alice",
        role: "TENANT_OWNER",
        createdAt: now
      },
      {
        id: "membership_bob_acme",
        tenantId: "tenant_acme",
        userId: "user_bob",
        role: "TENANT_ADMIN",
        createdAt: now
      },
      {
        id: "membership_pam_acme",
        tenantId: "tenant_acme",
        userId: "user_pam",
        role: "TENANT_ADMIN",
        createdAt: now
      },
      {
        id: "membership_victor_globex",
        tenantId: "tenant_globex",
        userId: "user_victor",
        role: "TENANT_VIEWER",
        createdAt: now
      }
    ],
    files: [],
    fileChunks: [],
    uploadSessions: []
  };
}
