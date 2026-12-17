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
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!order) return jsonError("Order not found.", 404);
  if (order.user_id !== user.id && user.role !== "admin") return jsonError("Forbidden.", 403);
  const tickets = db.prepare("SELECT * FROM tickets WHERE order_id = ?").all(id) as unknown[];
  const flags = db.prepare("SELECT * FROM fraud_flags WHERE user_id = ?").all(String(order.user_id)) as unknown[];
  const deliveries = db.prepare("SELECT * FROM delivery_queue WHERE recipient = ?").all(String(order.buyer_email)) as unknown[];
  return NextResponse.json({ order, tickets, fraudFlags: flags, deliveries });
}