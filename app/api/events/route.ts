import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createEvent } from "@/lib/db";
import { validateEventInput } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to create an event.", 401);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Event details are missing.");
  const parsed = validateEventInput(body);
  if (!parsed.ok) return jsonError(parsed.error);
  try {
    const event = createEvent(user.id, parsed.data);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
