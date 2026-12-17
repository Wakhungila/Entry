import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { applyRefund, logAudit } from "@/lib/db";
import { refundTransaction, paystackConfigured } from "@/lib/paystack";
import { sendRefundEmail } from "@/lib/email";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const { id } = await params;
  const body = (await readJsonBody(request)) ?? {};
  const ticketIds = Array.isArray(body.ticketIds) ? (body.ticketIds as string[]) : [];
  const amountCents = typeof body.amountCents === "number" ? body.amountCents : undefined;

  try {
    const db = getDb();
    const order = db.prepare(
      "SELECT o.id, o.event_id, o.total_cents, o.refunded_cents, o.paystack_reference, o.buyer_email, o.buyer_name, e.organizer_id, e.title, e.starts_at FROM orders o JOIN events e ON e.id = o.event_id WHERE o.id = ?",
    ).get(id) as
      | {
          id: string;
          event_id: string;
          total_cents: number;
          refunded_cents: number;
          paystack_reference: string | null;
          buyer_email: string;
          buyer_name: string;
          organizer_id: string;
          title: string;
          starts_at: string;
        }
      | undefined;
    if (!order) return jsonError("Order not found.", 404);

    const isAdmin = user.role === "admin";
    const isOwner = order.organizer_id === user.id;
    if (!isAdmin && !isOwner) return jsonError("You do not have access.", 403);

    const remaining = order.total_cents - (order.refunded_cents ?? 0);
    // Refund policy: no refunds within 24h of event start unless admin.
    const hoursUntil = (new Date(order.starts_at).getTime() - Date.now()) / 3600000;
    if (!isAdmin && hoursUntil < 24) return jsonError("Refunds are not available within 24 hours of the event.", 400);
    const refundAmount = amountCents && amountCents > 0 ? Math.min(amountCents, remaining) : remaining;
    if (refundAmount <= 0) return jsonError("Nothing left to refund.", 400);

    // Stripe refund (if configured and a payment intent exists).
    if (order.paystack_reference && paystackConfigured()) {
      const ok = await refundTransaction(order.paystack_reference, refundAmount);
      if (!ok) return jsonError("Refund failed at payment provider.", 502);
    }

    const result = applyRefund(order.id, refundAmount, ticketIds);

    logAudit({
      actorId: user.id,
      actorName: user.name,
      action: "order.refund",
      targetType: "order",
      targetId: order.id,
      details: JSON.stringify({ refundAmount, ticketIds }),
      ip: clientIp(request),
    });

    sendRefundEmail({
      to: order.buyer_email,
      buyerName: order.buyer_name,
      eventTitle: order.title,
      amountCents: refundAmount,
    }).catch(() => {});

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleRouteError(error);
  }
}
