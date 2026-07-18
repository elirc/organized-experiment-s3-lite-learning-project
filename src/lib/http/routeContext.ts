/*
 * What this file does: Bridges Next.js requests into the shared service/auth error model.
 * What calls it: API route handlers under src/app/api.
 * What it calls: src/server/demoApp.ts, src/lib/auth/session.ts, and src/lib/http/apiErrors.ts.
 * One thing a junior engineer would likely get wrong: Re-implementing session parsing in each route and ending up with inconsistent auth behavior.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireSessionFromHeaders, resolveSessionFromHeaders } from "../auth/session.ts";
import { toErrorResponse } from "./apiErrors.ts";
import { demoApp } from "../../server/demoApp.ts";

export async function readJsonBody(request: NextRequest): Promise<unknown> {
  return request.json();
}

export function getRequiredSession(request: NextRequest) {
  return requireSessionFromHeaders(request.headers, demoApp.repositories);
}

export function getOptionalSession(request: NextRequest) {
  return resolveSessionFromHeaders(request.headers, demoApp.repositories);
}

export function okJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export function handleRouteError(error: unknown) {
  const response = toErrorResponse(error);
  return NextResponse.json(response.body, { status: response.statusCode });
}
