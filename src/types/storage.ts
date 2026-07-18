/*
 * What this file does: Defines the core domain types used by repositories, services, auth, and tests.
 * What calls it: Every meaningful backend module under src/lib, src/repositories, src/services, and tests.
 * What it calls: No internal modules; this file is intentionally foundational.
 * One thing a junior engineer would likely get wrong: Treating tenant scope as optional and leaving tenantId off shared records.
 */

export type PlatformRole = "PLATFORM_ADMIN" | "USER";
export type TenantRole =
  | "TENANT_OWNER"
  | "TENANT_ADMIN"
  | "TENANT_MEMBER"
  | "TENANT_VIEWER";
export type FileVisibility = "PRIVATE" | "PUBLIC";
export type StoredFileStatus = "UPLOADING" | "READY" | "DELETED" | "FAILED";
export type UploadSessionStatus = "OPEN" | "COMPLETED" | "ABORTED" | "EXPIRED";
export type ReplicaName = "replicaA" | "replicaB";

export interface TenantRecord {
  id: string;
  name: string;
  slug: string;
  storageQuotaBytes: number;
  usageBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  platformRole: PlatformRole;
  createdAt: Date;
  updatedAt: Date;
}

export interface MembershipRecord {
  id: string;
  tenantId: string;
  userId: string;
  role: TenantRole;
  createdAt: Date;
}

export interface StoredFileRecord {
  id: string;
  tenantId: string;
  ownerUserId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  totalParts: number;
  visibility: FileVisibility;
  status: StoredFileStatus;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FileChunkRecord {
  id: string;
  tenantId: string;
  fileId: string;
  partNumber: number;
  sizeBytes: number;
  checksumSha256: string;
  replicaAPath: string;
  replicaBPath: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UploadSessionRecord {
  id: string;
  tenantId: string;
  fileId: string;
  initiatedById: string;
  idempotencyKey: string;
  expectedParts: number;
  status: UploadSessionStatus;
  expiresAt: Date;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthenticatedSession {
  userId: string;
  email: string;
  name: string;
  platformRole: PlatformRole;
  activeTenantId: string;
  tenantRole: TenantRole;
}

export interface InitiateUploadInput {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  totalParts: number;
  visibility: FileVisibility;
  idempotencyKey: string;
}

export interface UploadPartInput {
  partNumber: number;
  contentBase64: string;
}

export interface CompleteUploadInput {
  expectedTotalSize: number;
}

export interface CreateSignedUrlInput {
  expiresInSeconds: number;
}

export interface FileListItem {
  id: string;
  tenantId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  visibility: FileVisibility;
  status: StoredFileStatus;
  ownerUserId: string;
  createdAt: Date;
}

export interface SignedAccessPayload {
  fileId: string;
  tenantId: string;
  expiresAtEpochSeconds: number;
}
