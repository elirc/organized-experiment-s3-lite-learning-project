/*
 * What this file does: Accepts one multipart upload chunk, including retries for an already-sent part number.
 * What calls it: External upload clients.
 * What it calls: src/lib/http/routeContext.ts, src/lib/validation/fileSchemas.ts, and src/services/uploadService.ts.
 * One thing a junior engineer would likely get wrong: Appending retried chunks instead of replacing the prior part atomically.
 */

import { NextRequest } from "next/server";
import { parseUploadPartInput } from "../../../../../lib/validation/fileSchemas.ts";
import {
  getRequiredSession,
  handleRouteError,
  okJson,
  readJsonBody
} from "../../../../../lib/http/routeContext.ts";
import { demoApp } from "../../../../../server/demoApp.ts";

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const session = getRequiredSession(request);
    const { sessionId } = await context.params;
    const input = parseUploadPartInput(await readJsonBody(request));
    const result = await demoApp.services.uploadService.uploadPart(
      session,
      sessionId,
      input
    );
    return okJson({ data: result });
  } catch (error) {
    return handleRouteError(error);
  }
}
