import { NextResponse } from "next/server";
import { jsonError, handleRouteError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { sendTicketEmail } from "@/lib/email";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const { id } = await params;
  try {
    const db = getDb();
    const order = db.prepare(
      "SELECT o.id, o.reference, o.buyer_email, o.buyer_name, o.user_id, e.title, e.starts_at, e.venue FROM orders o JOIN events e ON e.id = o.event_id WHERE o.id = ?",
    ).get(id) as
      | { id: string; reference: string; buyer_email: string; buyer_name: string; user_id: string | null; title: string; starts_at: string; venue: string }
      | undefined;
    if (!order) return jsonError("Order not found.", 404);
    if (order.user_id !== user.id && user.role !== "admin") return jsonError("You do not have access.", 403);

    const tickets = db.prepare("SELECT code, tier_id FROM tickets WHERE order_id = ?").all(id) as { code: string; tier_id: string }[];
    const tierNames = new Map(
      (db.prepare("SELECT id, name FROM tiers").all() as { id: string; name: string }[]).map((t) => [t.id, t.name]),
    );
    await sendTicketEmail({
      to: order.buyer_email,
      buyerName: order.buyer_name,
      eventTitle: order.title,
      eventStartsAt: order.starts_at,
      venue: order.venue,
      reference: order.reference,
      tickets: tickets.map((t) => ({ code: t.code, tierName: tierNames.get(t.tier_id) ?? "Ticket" })),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
