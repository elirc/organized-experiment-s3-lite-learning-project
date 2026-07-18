/*
 * What this file does: Handles tenant-scoped metadata reads and deletes for one file.
 * What calls it: The dashboard and external REST clients.
 * What it calls: src/lib/http/routeContext.ts and src/server/demoApp.ts services.
 * One thing a junior engineer would likely get wrong: Deleting by fileId alone without scoping the lookup to the caller's tenant.
 */

import { NextRequest } from "next/server";
import {
  getRequiredSession,
  handleRouteError,
  okJson
} from "../../../../lib/http/routeContext.ts";
import { demoApp } from "../../../../server/demoApp.ts";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const session = getRequiredSession(request);
    const { fileId } = await context.params;
    const file = demoApp.services.fileService.getFileMetadata(session, fileId);
    return okJson({ data: file });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const session = getRequiredSession(request);
    const { fileId } = await context.params;
    const file = await demoApp.services.fileService.deleteFile(session, fileId);
    return okJson({ data: file });
  } catch (error) {
    return handleRouteError(error);
  }
}
