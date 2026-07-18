/*
 * What this file does: Throws typed auth and authorization failures before business logic mutates state.
 * What calls it: src/services/fileService.ts, src/services/uploadService.ts, and src/services/accessService.ts.
 * What it calls: src/lib/auth/permissions.ts and src/lib/http/apiErrors.ts.
 * One thing a junior engineer would likely get wrong: Checking the role but forgetting to verify the session is operating inside the same tenant.
 */

import type {
  AuthenticatedSession,
  StoredFileRecord,
  TenantRole
} from "../../types/storage.ts";
import { AuthenticationError, AuthorizationError } from "../http/apiErrors.ts";
import {
  canCreateOrUploadFiles,
  canDeleteFile,
  canGenerateSignedUrl,
  canReadFileWithinTenant,
  hasTenantRoleAtLeast
} from "./permissions.ts";

export function requireSession(
  session: AuthenticatedSession | null | undefined
): AuthenticatedSession {
  if (!session) {
    throw new AuthenticationError();
  }

  return session;
}

export function requireTenantRole(
  session: AuthenticatedSession,
  minimum: TenantRole
) {
  if (!hasTenantRoleAtLeast(session.tenantRole, minimum)) {
    throw new AuthorizationError(
      `Role ${session.tenantRole} cannot perform this action`
    );
  }
}

export function requireCanUpload(session: AuthenticatedSession) {
  if (!canCreateOrUploadFiles(session)) {
    throw new AuthorizationError("Your tenant role cannot upload files");
  }
}

export function requireFileReadAccess(
  session: AuthenticatedSession,
  file: StoredFileRecord
) {
  if (!canReadFileWithinTenant(session, file)) {
    throw new AuthorizationError("You cannot read files from another tenant");
  }
}

export function requireFileDeleteAccess(
  session: AuthenticatedSession,
  file: StoredFileRecord
) {
  if (!canDeleteFile(session, file)) {
    throw new AuthorizationError("You cannot delete this file");
  }
}

export function requireSignedUrlAccess(
  session: AuthenticatedSession,
  file: StoredFileRecord
) {
  if (!canGenerateSignedUrl(session, file)) {
    throw new AuthorizationError("You cannot generate a signed URL for this file");
  }
}
