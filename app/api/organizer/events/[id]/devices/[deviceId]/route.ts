import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { deleteEventDevice, updateEventDevice } from "@/lib/devices";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; deviceId: string }> };

export async function PATCH(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage scanner devices.", 401);
  const { id, deviceId } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Choose what to change.");
  try {
    const device = updateEventDevice(id, user.id, deviceId, {
      name: body.name,
      location: body.location,
      status: body.status,
    });
    return NextResponse.json({ device });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage scanner devices.", 401);
  const { id, deviceId } = await context.params;
  try {
    deleteEventDevice(id, user.id, deviceId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
