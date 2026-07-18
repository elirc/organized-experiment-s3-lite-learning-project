/*
 * What this file does: Resolves tenant memberships and roles for authorization.
 * What calls it: src/lib/auth/session.ts and services that need explicit membership checks.
 * What it calls: src/lib/db/inMemoryDatabase.ts.
 * One thing a junior engineer would likely get wrong: Looking up a user by userId only and forgetting that roles are tenant-specific.
 */

import type { InMemoryDatabase } from "../lib/db/inMemoryDatabase.ts";
import type { MembershipRecord } from "../types/storage.ts";

export class MembershipRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  findByTenantAndUser(
    tenantId: string,
    userId: string
  ): MembershipRecord | null {
    for (const membership of this.db.memberships.values()) {
      // Tenant scoping lives inside the repository so callers cannot accidentally read another tenant's role.
      if (membership.tenantId === tenantId && membership.userId === userId) {
        return structuredClone(membership);
      }
    }

    return null;
  }
}
