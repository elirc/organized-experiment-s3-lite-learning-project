/*
 * What this file does: Streams a reassembled file to an authenticated tenant member, a public client, or a signed URL holder.
 * What calls it: The dashboard and any direct download clients.
 * What it calls: src/lib/http/routeContext.ts and src/services/accessService.ts.
 * One thing a junior engineer would likely get wrong: Returning file bytes before checking signed-token validity or tenant membership.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  getOptionalSession,
  handleRouteError
} from "../../../../../lib/http/routeContext.ts";
import { demoApp } from "../../../../../server/demoApp.ts";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    const session = getOptionalSession(request);
    const { fileId } = await context.params;
    const signature = request.nextUrl.searchParams.get("signature");
    const result = await demoApp.services.accessService.downloadFile({
      fileId,
      session,
      signature
    });

    return new NextResponse(result.buffer, {
      status: 200,
      headers: {
        "content-type": result.file.mimeType,
        "content-length": String(result.buffer.length),
        "content-disposition": `attachment; filename="${result.file.originalName}"`
      }
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
