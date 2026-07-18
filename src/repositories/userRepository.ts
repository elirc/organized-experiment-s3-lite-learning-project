/*
 * What this file does: Owns lookup access to user records for auth/session resolution.
 * What calls it: src/lib/auth/session.ts and src/server/container.ts.
 * What it calls: src/lib/db/inMemoryDatabase.ts.
 * One thing a junior engineer would likely get wrong: Returning the mutable stored object and letting callers edit auth-critical user state accidentally.
 */

import type { InMemoryDatabase } from "../lib/db/inMemoryDatabase.ts";
import type { UserRecord } from "../types/storage.ts";

export class UserRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  findById(userId: string): UserRecord | null {
    const user = this.db.users.get(userId);
    return user ? structuredClone(user) : null;
  }
}
