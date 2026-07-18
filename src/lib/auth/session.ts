/*
 * What this file does: Resolves a request's mock session from headers into a tenant-aware authenticated context.
 * What calls it: Next.js route handlers in src/app/api/... and tests that want HTTP-like auth resolution.
 * What it calls: src/repositories/userRepository.ts and src/repositories/membershipRepository.ts.
 * One thing a junior engineer would likely get wrong: Trusting the tenant role from the request header instead of looking it up from membership data.
 */

import type { AuthenticatedSession } from "../../types/storage.ts";
import { AuthenticationError } from "../http/apiErrors.ts";
import type { MembershipRepository } from "../../repositories/membershipRepository.ts";
import type { UserRepository } from "../../repositories/userRepository.ts";

export type HeaderSource = Headers | Map<string, string> | Record<string, string | undefined>;

export interface SessionDependencies {
  userRepository: UserRepository;
  membershipRepository: MembershipRepository;
}

function readHeader(source: HeaderSource, name: string): string | undefined {
  if (source instanceof Headers) {
    return source.get(name) ?? undefined;
  }

  if (source instanceof Map) {
    return source.get(name);
  }

  const match = Object.entries(source).find(
    ([key]) => key.toLowerCase() === name.toLowerCase()
  );

  return match?.[1];
}

export function resolveSessionFromHeaders(
  headers: HeaderSource,
  dependencies: SessionDependencies
): AuthenticatedSession | null {
  const userId = readHeader(headers, "x-user-id");
  const activeTenantId = readHeader(headers, "x-tenant-id");

  if (!userId || !activeTenantId) {
    return null;
  }

  const user = dependencies.userRepository.findById(userId);
  const membership = dependencies.membershipRepository.findByTenantAndUser(
    activeTenantId,
    userId
  );

  if (!user || !membership) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    platformRole: user.platformRole,
    activeTenantId,
    tenantRole: membership.role
  };
}

export function requireSessionFromHeaders(
  headers: HeaderSource,
  dependencies: SessionDependencies
): AuthenticatedSession {
  const session = resolveSessionFromHeaders(headers, dependencies);

  // ⚠️ SENIOR NOTE: A missing membership is treated as unauthenticated rather than forbidden
  // so callers do not leak whether a user ID exists in another tenant.
  if (!session) {
    throw new AuthenticationError();
  }

  return session;
}
