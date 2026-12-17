import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb, applyRefund } from "@/lib/db";
import { refundTransaction, paystackConfigured } from "@/lib/paystack";
import { sendRefundEmail } from "@/lib/email";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const { id } = await params;
  const body = (await readJsonBody(request)) ?? {};
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";

  try {
    const db = getDb();
    const order = db.prepare(
      "SELECT o.id, o.user_id, o.event_id, o.total_cents, o.refunded_cents, o.paystack_reference, o.buyer_email, o.buyer_name, o.created_at, e.title, e.starts_at FROM orders o JOIN events e ON e.id = o.event_id WHERE o.id = ?",
    ).get(id) as
      | {
          id: string;
          user_id: string | null;
          event_id: string;
          total_cents: number;
          refunded_cents: number;
          paystack_reference: string | null;
          buyer_email: string;
          buyer_name: string;
          title: string;
          starts_at: string;
          created_at: string;
        }
      | undefined;
    if (!order) return jsonError("Order not found.", 404);
    if (order.user_id !== user.id) return jsonError("You can only request a refund for your own order.", 403);

    const remaining = order.total_cents - (order.refunded_cents ?? 0);
    if (remaining <= 0) return jsonError("This order has already been refunded.", 400);

    const hoursUntil = (new Date(order.starts_at).getTime() - Date.now()) / 3600000;
    const withinFiveHours = Date.now() - new Date(order.created_at).getTime() <= 5 * 3600000;
    const withinPolicy = withinFiveHours || hoursUntil >= 24;

    if (!withinPolicy) {
      // Queue for manual review.
      const reqId = `rr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      db.prepare("INSERT INTO refund_requests (id, order_id, user_id, reason, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)").run(
        reqId, order.id, user.id, reason, new Date().toISOString(),
      );
      return NextResponse.json({ ok: true, status: "pending_review", message: "Your refund request has been submitted for review." });
    }

    if (order.paystack_reference && paystackConfigured()) {
      const ok = await refundTransaction(order.paystack_reference, remaining);
      if (!ok) return jsonError("Refund failed at payment provider.", 502);
    }
    const result = applyRefund(order.id, remaining, []);
    sendRefundEmail({ to: order.buyer_email, buyerName: order.buyer_name, eventTitle: order.title, amountCents: remaining }).catch(() => {});
    return NextResponse.json({ ok: true, refundStatus: "refunded", ...result });
  } catch (error) {
    return handleRouteError(error);
  }
}