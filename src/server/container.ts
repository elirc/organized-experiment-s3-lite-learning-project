/*
 * What this file does: Wires repositories, services, auth dependencies, and storage into one app container.
 * What calls it: src/server/demoApp.ts and the test suite.
 * What it calls: The in-memory database, demo seed, repositories, services, and storage adapter.
 * One thing a junior engineer would likely get wrong: Instantiating services ad hoc in routes and accidentally giving each request a different in-memory state.
 */

import path from "node:path";
import { createDemoSeed } from "../lib/db/demoSeed.ts";
import {
  InMemoryDatabase,
  type DatabaseSeed
} from "../lib/db/inMemoryDatabase.ts";
import { LocalReplicaStorage } from "../lib/storage/localReplicaStorage.ts";
import { MembershipRepository } from "../repositories/membershipRepository.ts";
import { FileRepository } from "../repositories/fileRepository.ts";
import { TenantRepository } from "../repositories/tenantRepository.ts";
import { UploadSessionRepository } from "../repositories/uploadSessionRepository.ts";
import { UserRepository } from "../repositories/userRepository.ts";
import { AccessService } from "../services/accessService.ts";
import { FileService } from "../services/fileService.ts";
import { UploadService } from "../services/uploadService.ts";

export interface AppContainer {
  db: InMemoryDatabase;
  storage: LocalReplicaStorage;
  repositories: {
    userRepository: UserRepository;
    membershipRepository: MembershipRepository;
    tenantRepository: TenantRepository;
    fileRepository: FileRepository;
    uploadSessionRepository: UploadSessionRepository;
  };
  services: {
    fileService: FileService;
    uploadService: UploadService;
    accessService: AccessService;
  };
  config: {
    signedUrlSecret: string;
    storageRoot: string;
  };
}

export interface CreateAppContainerOptions {
  seed?: DatabaseSeed;
  storageRoot?: string;
  signedUrlSecret?: string;
}

export function createAppContainer(
  options: CreateAppContainerOptions = {}
): AppContainer {
  const db = new InMemoryDatabase(options.seed ?? createDemoSeed());
  const storageRoot = options.storageRoot ?? path.join(process.cwd(), "storage");
  const signedUrlSecret = options.signedUrlSecret ?? "learning-demo-secret";
  const storage = new LocalReplicaStorage(storageRoot);
  const repositories = {
    userRepository: new UserRepository(db),
    membershipRepository: new MembershipRepository(db),
    tenantRepository: new TenantRepository(db),
    fileRepository: new FileRepository(db),
    uploadSessionRepository: new UploadSessionRepository(db)
  };
  const nextId = (prefix: string) => db.nextId(prefix);
  const services = {
    fileService: new FileService({
      fileRepository: repositories.fileRepository,
      tenantRepository: repositories.tenantRepository,
      uploadSessionRepository: repositories.uploadSessionRepository,
      storage,
      nextId
    }),
    uploadService: new UploadService({
      fileRepository: repositories.fileRepository,
      tenantRepository: repositories.tenantRepository,
      uploadSessionRepository: repositories.uploadSessionRepository,
      storage,
      nextId
    }),
    accessService: new AccessService({
      fileRepository: repositories.fileRepository,
      storage,
      signedUrlSecret
    })
  };

  return {
    db,
    storage,
    repositories,
    services,
    config: {
      signedUrlSecret,
      storageRoot
    }
  };
}
