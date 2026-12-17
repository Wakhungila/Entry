import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { feeFor } from "@/lib/format";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const body = await readJsonBody(request);
  const eventId = typeof body?.eventId === "string" ? body.eventId : "";
  const tierId = typeof body?.tierId === "string" ? body.tierId : "";
  const attendees = Array.isArray(body?.attendees) ? body.attendees : [];
  if (!eventId || !tierId || attendees.length === 0) return jsonError("Event, tier, and attendees are required.", 400);
  try {
    const db = getDb();
    const tier = db.prepare("SELECT * FROM tiers WHERE id = ? AND event_id = ?").get(tierId, eventId) as
      | { id: string; name: string; price_cents: number; quantity: number; sold: number; bundle_size: number; comp_sold: number }
      | undefined;
    if (!tier) throw new Error("Tier not found.");
    const bundleSize = tier.bundle_size ?? 1;
    const capacity = tier.quantity * bundleSize;
    const remaining = Math.max(0, Math.floor((capacity - tier.sold - (tier.comp_sold ?? 0)) / bundleSize));
    if (attendees.length > remaining) throw new Error(`Only ${remaining} tickets left.`);
    const subtotal = tier.price_cents * attendees.length;
    const feeCents = feeFor(subtotal);
    const totalCents = subtotal + feeCents;
    const orderId = `ord_${Date.now()}`;
    const reference = `BULK-${Date.now()}`;
    const createdAt = new Date().toISOString();
    db.prepare("INSERT INTO orders (id, user_id, event_id, reference, subtotal_cents, fee_cents, total_cents, status, payment_status, buyer_name, buyer_email, created_at, payment_provider, currency) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_payment', 'pending', ?, ?, ?, 'paystack', 'KES')").run(
      orderId, user.id, eventId, reference, subtotal, feeCents, totalCents, user.name, user.email, createdAt,
    );
    const insertTicket = db.prepare("INSERT INTO tickets (id, order_id, event_id, tier_id, code, attendee_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const a of attendees) {
      const name = typeof a?.name === "string" ? a.name : user.name;
      const code = `TKT-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
      insertTicket.run(`tkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, orderId, eventId, tierId, code, name, createdAt);
    }
    db.prepare("UPDATE tiers SET sold = sold + ? WHERE id = ?").run(attendees.length * bundleSize, tierId);
    return NextResponse.json({ orderId, reference, totalCents }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}