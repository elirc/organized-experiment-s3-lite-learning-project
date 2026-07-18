/*
 * What this file does: Finalizes a multipart upload and moves the file to READY if all invariants hold.
 * What calls it: External upload clients.
 * What it calls: src/lib/http/routeContext.ts, src/lib/validation/fileSchemas.ts, and src/services/uploadService.ts.
 * One thing a junior engineer would likely get wrong: Trusting the client when it says the upload is complete instead of checking part continuity and total size.
 */

import { NextRequest } from "next/server";
import { parseCompleteUploadInput } from "../../../../../lib/validation/fileSchemas.ts";
import {
  getRequiredSession,
  handleRouteError,
  okJson,
  readJsonBody
} from "../../../../../lib/http/routeContext.ts";
import { demoApp } from "../../../../../server/demoApp.ts";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const session = getRequiredSession(request);
    const { sessionId } = await context.params;
    const input = parseCompleteUploadInput(await readJsonBody(request));
    const result = demoApp.services.uploadService.completeUpload(
      session,
      sessionId,
      input
    );
    return okJson({ data: result });
  } catch (error) {
    return handleRouteError(error);
  }
}
