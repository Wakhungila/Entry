import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getOwnedEvent, setEventSalesPaused, updateEvent, updateEventStatus, findPasskeysByUser } from "@/lib/db";
import { validateEventInput } from "@/lib/validate";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to view this event.", 401);
  const { id } = await context.params;
  const event = getOwnedEvent(id, user.id);
  if (!event) return jsonError("Event not found.", 404);
  return NextResponse.json({ event });
}

export async function PUT(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to update this event.", 401);
  const { id } = await context.params;
  const existing = getOwnedEvent(id, user.id);
  if (!existing) return jsonError("Event not found.", 404);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Event details are missing.");
  const parsed = validateEventInput(body);
  if (!parsed.ok) return jsonError(parsed.error);
  try {
    const event = updateEvent(id, user.id, parsed.data);
    return NextResponse.json({ event });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to update this event.", 401);
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Choose a setting to update.");

  try {
    let status: "draft" | "published" | undefined;
    if (body.status !== undefined) {
      if (body.status !== "draft" && body.status !== "published") return jsonError("Choose draft or published.");
      status = body.status;
    }
    const changesPaused = typeof body.salesPaused === "boolean";
    if (!status && !changesPaused) return jsonError("Choose a setting to update.");

    let result: Record<string, unknown> = { id };
    if (status === "published" && findPasskeysByUser(user.id).length === 0) {
      return jsonError("Add a passkey before publishing an event.", 403);
    }
    if (status) {
      const event = updateEventStatus(id, user.id, status);
      result = { ...result, ...event, status };
    }
    if (changesPaused) {
      const paused = setEventSalesPaused(id, user.id, body.salesPaused as boolean);
      result = { ...result, ...paused };
    }
    return NextResponse.json({ event: result });
  } catch (error) {
    return handleRouteError(error);
  }
}
