/*
 * What this file does: Exports the singleton app container used by the scaffolded Next.js UI and API routes.
 * What calls it: Route handlers, demo pages, and hooks that need live app services.
 * What it calls: src/server/container.ts.
 * One thing a junior engineer would likely get wrong: Recreating the container on every import and wiping in-memory state between requests.
 */

import { createAppContainer } from "./container.ts";

export const demoApp = createAppContainer();
