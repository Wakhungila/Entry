import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 1_000_000) return null;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function handleRouteError(error: unknown) {
  if (error instanceof AppError) return jsonError(error.message, error.status);
  console.error("[api]", error);
  return jsonError("Something went wrong. Try again.", 500);
}
