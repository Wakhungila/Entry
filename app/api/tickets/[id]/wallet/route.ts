import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const db = getDb();
  const owner = db.prepare(
    "SELECT o.user_id FROM tickets t JOIN orders o ON o.id = t.order_id WHERE t.id = ?",
  ).get(id) as { user_id: string | null } | undefined;
  if (!owner || owner.user_id !== user.id) return jsonError("You do not have access to this ticket.", 403);
  const row = db.prepare(
    "SELECT t.id, t.code, t.attendee_name, e.title, e.starts_at, e.venue, e.city, e.timezone FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.id = ?",
  ).get(id) as
    | { id: string; code: string; attendee_name: string; title: string; starts_at: string; venue: string; city: string; timezone: string }
    | undefined;
  if (!row) return jsonError("Ticket not found.", 404);
  const pass = {
    formatVersion: 1,
    passTypeIdentifier: "pass.com.entry.ticket",
    serialNumber: row.id,
    teamIdentifier: "ENTRY",
    organizationName: "Entry",
    description: row.title,
    eventTicket: {
      primaryFields: [{ key: "event", label: "Event", value: row.title }],
      secondaryFields: [{ key: "venue", label: "Venue", value: `${row.venue}, ${row.city}` }],
      auxiliaryFields: [{ key: "code", label: "Ticket code", value: row.code }],
    },
    barcode: { message: `entry:${row.code}`, format: "PKBarcodeFormatQR", messageEncoding: "iso-8859-1" },
  };
  return NextResponse.json(pass, {
    headers: { "Content-Disposition": `attachment; filename="ticket-${row.code}.json"` },
  });
}