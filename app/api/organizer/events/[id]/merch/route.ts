import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await context.params;
  const db = getDb();
  const event = db.prepare("SELECT id FROM events WHERE id = ? AND organizer_id = ?").get(id, user.id);
  if (!event) return jsonError("Event not found.", 404);
  const rows = db.prepare("SELECT id, name, price_cents, stock, created_at FROM merch_items WHERE event_id = ? ORDER BY created_at").all(id);
  return NextResponse.json({ items: rows });
}

export async function POST(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Merch details are missing.");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const priceCents = typeof body.priceCents === "number" ? Math.round(body.priceCents) : 0;
  const stock = typeof body.stock === "number" ? Math.round(body.stock) : 0;
  if (name.length < 2) return jsonError("Enter a merch name.");
  if (priceCents < 0) return jsonError("Price cannot be negative.");
  if (stock < 0) return jsonError("Stock cannot be negative.");
  const db = getDb();
  const event = db.prepare("SELECT id FROM events WHERE id = ? AND organizer_id = ?").get(id, user.id);
  if (!event) return jsonError("Event not found.", 404);
  const itemId = `merch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  db.prepare("INSERT INTO merch_items (id, event_id, name, price_cents, stock, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    itemId, id, name, priceCents, stock, new Date().toISOString(),
  );
  return NextResponse.json({ id: itemId }, { status: 201 });
}