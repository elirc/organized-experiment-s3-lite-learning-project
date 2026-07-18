/*
 * What this file does: Handles file listing and upload-session creation for the active tenant.
 * What calls it: src/hooks/useFiles.ts and external REST clients.
 * What it calls: src/lib/http/routeContext.ts, src/lib/validation/fileSchemas.ts, and src/server/demoApp.ts services.
 * One thing a junior engineer would likely get wrong: Putting upload initiation rules here instead of delegating to the service layer.
 */

import { NextRequest } from "next/server";
import { parseInitiateUploadInput } from "../../../lib/validation/fileSchemas.ts";
import {
  getRequiredSession,
  handleRouteError,
  okJson,
  readJsonBody
} from "../../../lib/http/routeContext.ts";
import { demoApp } from "../../../server/demoApp.ts";

export async function GET(request: NextRequest) {
  try {
    const session = getRequiredSession(request);
    const files = demoApp.services.fileService.listFiles(session);
    return okJson({ data: files });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = getRequiredSession(request);
    const input = parseInitiateUploadInput(await readJsonBody(request));
    const result = demoApp.services.fileService.initiateUpload(session, input);
    return okJson({ data: result }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
