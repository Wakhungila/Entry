import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createEventDevice, getEventDevices } from "@/lib/devices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage scanner devices.", 401);
  const { id } = await context.params;
  try {
    return NextResponse.json({ devices: getEventDevices(id, user.id) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to add scanner devices.", 401);
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter a device name.");
  try {
    const device = createEventDevice(id, user.id, { name: body.name, location: body.location });
    return NextResponse.json({ device }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
