/*
 * What this file does: Reads and updates tenant-level quota and usage state.
 * What calls it: src/services/fileService.ts and src/services/uploadService.ts.
 * What it calls: src/lib/db/inMemoryDatabase.ts and src/lib/http/apiErrors.ts.
 * One thing a junior engineer would likely get wrong: Updating usageBytes outside a single repository and making quota accounting impossible to audit.
 */

import type { InMemoryDatabase } from "../lib/db/inMemoryDatabase.ts";
import { NotFoundError } from "../lib/http/apiErrors.ts";
import type { TenantRecord } from "../types/storage.ts";

export class TenantRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  findById(tenantId: string): TenantRecord | null {
    const tenant = this.db.tenants.get(tenantId);
    return tenant ? structuredClone(tenant) : null;
  }

  requireById(tenantId: string): TenantRecord {
    const tenant = this.findById(tenantId);

    if (!tenant) {
      throw new NotFoundError("Tenant not found");
    }

    return tenant;
  }

  adjustUsageBytes(tenantId: string, deltaBytes: number): TenantRecord {
    const tenant = this.db.tenants.get(tenantId);

    if (!tenant) {
      throw new NotFoundError("Tenant not found");
    }

    tenant.usageBytes = Math.max(0, tenant.usageBytes + deltaBytes);
    tenant.updatedAt = new Date();
    return structuredClone(tenant);
  }
}
