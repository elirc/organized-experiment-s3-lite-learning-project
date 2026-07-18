/*
 * What this file does: Centralizes tenant-role and file-visibility rules so permission logic is reviewable in one place.
 * What calls it: src/lib/auth/guards.ts plus the service layer.
 * What it calls: Core domain types only.
 * One thing a junior engineer would likely get wrong: Duplicating permission checks in routes and letting them drift apart over time.
 */

import type {
  AuthenticatedSession,
  StoredFileRecord,
  TenantRole
} from "../../types/storage.ts";

const tenantRoleRank: Record<TenantRole, number> = {
  TENANT_VIEWER: 1,
  TENANT_MEMBER: 2,
  TENANT_ADMIN: 3,
  TENANT_OWNER: 4
};

export function hasTenantRoleAtLeast(
  actual: TenantRole,
  minimum: TenantRole
): boolean {
  return tenantRoleRank[actual] >= tenantRoleRank[minimum];
}

export function canCreateOrUploadFiles(session: AuthenticatedSession): boolean {
  return hasTenantRoleAtLeast(session.tenantRole, "TENANT_MEMBER");
}

export function canDeleteFile(
  session: AuthenticatedSession,
  file: StoredFileRecord
): boolean {
  if (session.platformRole === "PLATFORM_ADMIN") {
    return true;
  }

  if (session.activeTenantId !== file.tenantId) {
    return false;
  }

  if (file.ownerUserId === session.userId) {
    return true;
  }

  return hasTenantRoleAtLeast(session.tenantRole, "TENANT_ADMIN");
}

export function canReadFileWithinTenant(
  session: AuthenticatedSession,
  file: StoredFileRecord
): boolean {
  if (session.platformRole === "PLATFORM_ADMIN") {
    return true;
  }

  return session.activeTenantId === file.tenantId;
}

export function canGenerateSignedUrl(
  session: AuthenticatedSession,
  file: StoredFileRecord
): boolean {
  return canReadFileWithinTenant(session, file);
}
