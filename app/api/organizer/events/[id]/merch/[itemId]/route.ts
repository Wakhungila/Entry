import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string; itemId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id, itemId } = await context.params;
  const db = getDb();
  const event = db.prepare("SELECT id FROM events WHERE id = ? AND organizer_id = ?").get(id, user.id);
  if (!event) return jsonError("Event not found.", 404);
  db.prepare("DELETE FROM merch_items WHERE id = ? AND event_id = ?").run(itemId, id);
  return NextResponse.json({ ok: true });
}