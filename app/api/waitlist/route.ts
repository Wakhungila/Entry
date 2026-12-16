import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { getDb } from "@/lib/db";
import { newId } from "@/lib/security";
import { validateEmail } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body) return jsonError("Missing details.");
  const eventId = typeof body.eventId === "string" ? body.eventId : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!eventId) return jsonError("Choose an event.");
  if (name.length < 2) return jsonError("Enter your name.");
  if (!validateEmail(email)) return jsonError("Enter a valid email.");
  const db = getDb();
  const event = db.prepare("SELECT id FROM events WHERE id = ?").get(eventId);
  if (!event) return jsonError("Event not found.", 404);
  db.prepare("INSERT INTO waitlist (id, event_id, name, email, created_at) VALUES (?, ?, ?, ?, ?)").run(
    newId("wl"),
    eventId,
    name,
    email,
    new Date().toISOString(),
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
