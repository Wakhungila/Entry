import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { deviceCheckIn, getDeviceScanLookup } from "@/lib/devices";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ token: string }> };

export async function GET(_request: Request, context: Context) {
  const { token } = await context.params;
  const lookup = getDeviceScanLookup(token);
  if (lookup.state === "missing") return jsonError("Scanner device not found.", 404);
  if (lookup.state === "revoked") return jsonError("This scanner device has been revoked by the organizer.", 410);
  const { device, event, stats } = lookup.context;
  return NextResponse.json({
    device: {
      id: device.id,
      name: device.name,
      location: device.location,
      status: device.status,
      lastSeenAt: device.lastSeenAt,
      lastCheckinAt: device.lastCheckinAt,
      checkins: device.checkins,
    },
    event,
    stats,
  });
}

export async function POST(request: Request, context: Context) {
  const { token } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter a ticket code.");
  const code = typeof body.code === "string" ? body.code : "";
  if (!code.trim()) return NextResponse.json({ status: "invalid", message: "Enter a ticket code." });
  try {
    const result = deviceCheckIn(token, code);
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}
