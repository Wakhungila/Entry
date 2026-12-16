import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { adminDeleteEvent, adminSetEventPaused, adminSetEventStatus } from "@/lib/admin";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Choose a setting to update.");

  try {
    let event = null;
    if (body.status !== undefined) {
      if (body.status !== "draft" && body.status !== "published") return jsonError("Choose draft or published.");
      event = adminSetEventStatus(id, body.status);
    }
    if (typeof body.salesPaused === "boolean") {
      event = adminSetEventPaused(id, body.salesPaused);
    }
    if (!event) return jsonError("Choose a setting to update.");
    return NextResponse.json({ event });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  const { id } = await context.params;
  try {
    const result = adminDeleteEvent(id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleRouteError(error);
  }
}
