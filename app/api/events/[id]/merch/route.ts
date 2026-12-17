import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const db = getDb();
  const rows = db.prepare("SELECT id, name, price_cents, stock FROM merch_items WHERE event_id = ? AND stock > 0 ORDER BY created_at").all(id);
  return NextResponse.json({ items: rows });
}