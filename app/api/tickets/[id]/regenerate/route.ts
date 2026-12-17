import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { newId } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const db = getDb();
  const ticket = db.prepare("SELECT t.id, o.user_id FROM tickets t JOIN orders o ON o.id = t.order_id WHERE t.id = ?").get(id) as { id: string; user_id: string } | undefined;
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ticket.user_id !== user.id && user.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const code = newId("tkt");
  db.prepare("UPDATE tickets SET code = ? WHERE id = ?").run(code, id);
  return NextResponse.json({ code });
}
