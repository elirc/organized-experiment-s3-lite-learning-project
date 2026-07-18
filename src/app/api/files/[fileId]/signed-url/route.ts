/*
 * What this file does: Generates a signed download URL for a READY file in the caller's tenant.
 * What calls it: The dashboard and external REST clients.
 * What it calls: src/lib/http/routeContext.ts, src/lib/validation/fileSchemas.ts, and src/services/accessService.ts.
 * One thing a junior engineer would likely get wrong: Signing the URL in the route and bypassing centralized expiry and verification code.
 */

import { NextRequest } from "next/server";
import { parseCreateSignedUrlInput } from "../../../../../lib/validation/fileSchemas.ts";
import {
  getRequiredSession,
  handleRouteError,
  okJson,
  readJsonBody
} from "../../../../../lib/http/routeContext.ts";
import { demoApp } from "../../../../../server/demoApp.ts";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const session = getRequiredSession(request);
    const { fileId } = await context.params;
    const input = parseCreateSignedUrlInput(await readJsonBody(request));
    const result = demoApp.services.accessService.createSignedUrl(
      session,
      fileId,
      input
    );
    return okJson({ data: result }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
