/*
 * What this file does: Provides the in-memory persistence backing for the demo app and test suite.
 * What calls it: src/server/container.ts creates one database per app container.
 * What it calls: src/lib/db/demoSeed.ts for initial records.
 * One thing a junior engineer would likely get wrong: Sharing one mutable singleton across tests and accidentally coupling unrelated scenarios.
 */

import type {
  FileChunkRecord,
  MembershipRecord,
  StoredFileRecord,
  TenantRecord,
  UploadSessionRecord,
  UserRecord
} from "../../types/storage.ts";

export interface DatabaseSeed {
  tenants: TenantRecord[];
  users: UserRecord[];
  memberships: MembershipRecord[];
  files: StoredFileRecord[];
  fileChunks: FileChunkRecord[];
  uploadSessions: UploadSessionRecord[];
}

export class InMemoryDatabase {
  public readonly tenants = new Map<string, TenantRecord>();
  public readonly users = new Map<string, UserRecord>();
  public readonly memberships = new Map<string, MembershipRecord>();
  public readonly files = new Map<string, StoredFileRecord>();
  public readonly fileChunks = new Map<string, FileChunkRecord>();
  public readonly uploadSessions = new Map<string, UploadSessionRecord>();
  private idCounter = 1;

  constructor(seed: DatabaseSeed) {
    this.loadTable(this.tenants, seed.tenants);
    this.loadTable(this.users, seed.users);
    this.loadTable(this.memberships, seed.memberships);
    this.loadTable(this.files, seed.files);
    this.loadTable(this.fileChunks, seed.fileChunks);
    this.loadTable(this.uploadSessions, seed.uploadSessions);
  }

  nextId(prefix: string) {
    const id = `${prefix}_${String(this.idCounter).padStart(6, "0")}`;
    this.idCounter += 1;
    return id;
  }

  private loadTable<T extends { id: string }>(table: Map<string, T>, rows: T[]) {
    for (const row of rows) {
      table.set(row.id, structuredClone(row));
    }
  }
}
