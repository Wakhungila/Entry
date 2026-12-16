import { NextResponse } from "next/server";
import { jsonError, readJsonBody, handleRouteError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb, saveEvent, unsaveEvent, getSavedEventSummaries } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const events = getSavedEventSummaries(user.id);
  return NextResponse.json({ events });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const body = await readJsonBody(request);
  const eventId = typeof body?.eventId === "string" ? body.eventId : "";
  if (!eventId) return jsonError("Choose an event.");
  try {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events WHERE id = ?").get(eventId);
    if (!event) return jsonError("Event not found.", 404);
    saveEvent(user.id, eventId);
    return NextResponse.json({ ok: true, saved: true });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const body = await readJsonBody(request);
  const eventId = typeof body?.eventId === "string" ? body.eventId : "";
  if (!eventId) return jsonError("Choose an event.");
  unsaveEvent(user.id, eventId);
  return NextResponse.json({ ok: true, saved: false });
}
