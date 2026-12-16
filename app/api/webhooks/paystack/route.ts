import { NextResponse } from "next/server";
import { verifyPaystackSignature, paystackConfigured, verifyTransaction, paystackMockMode } from "@/lib/paystack";
import { createOrder } from "@/lib/db";
import { getDb } from "@/lib/db";
import { sendTicketEmail } from "@/lib/email";
import { incrementPromoUse } from "@/lib/promo";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!paystackConfigured()) return NextResponse.json({ error: "payments not configured" }, { status: 503 });
  const raw = await request.text();
  const sig = request.headers.get("x-paystack-signature");
  if (!verifyPaystackSignature(raw, sig)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  let event: { event?: string; data?: Record<string, unknown> };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (event.event === "charge.success") {
    const data = event.data ?? {};
    const reference = String(data.reference ?? "");
    const metadata = (data.metadata ?? {}) as Record<string, unknown>;

    // Harden: verify the transaction with Paystack before finalizing.
    // In mock mode (no real keys), skip remote verification.
    const mock = paystackMockMode();
    let verified: { status: string; amount: number } | null = null;
    if (!mock) {
      verified = await verifyTransaction(reference);
      if (!verified || verified.status !== "success") {
        console.error("[webhook] verification failed", reference, verified?.status);
        return NextResponse.json({ received: true });
      }
    }
    const userId = String(metadata.userId ?? "");
    const eventId = String(metadata.eventId ?? "");
    const buyerName = String(metadata.buyerName ?? "");
    const buyerEmail = String(metadata.buyerEmail ?? "");
    const items = Array.isArray(metadata.items) ? (metadata.items as { tierId: string; quantity: number }[]) : [];
    // Amount check against DB tiers.
    let expectedTotal = 0;
    try {
      const { getDb } = await import("@/lib/db");
      const db = getDb();
      for (const it of items) {
        const tier = db.prepare("SELECT price_cents FROM tiers WHERE id = ?").get(it.tierId) as { price_cents: number } | undefined;
        if (tier) expectedTotal += tier.price_cents * it.quantity;
      }
      const { feeFor } = await import("@/lib/format");
      expectedTotal += feeFor(expectedTotal);
    } catch {
      expectedTotal = 0;
    }
    if (verified && expectedTotal > 0 && verified.amount !== expectedTotal) {
      console.error("[webhook] amount mismatch", verified.amount, expectedTotal);
      return NextResponse.json({ received: true });
    }
    if (userId && eventId && buyerName && buyerEmail && items.length && reference) {
      try {
        const order = createOrder(
          userId,
          buyerName,
          buyerEmail,
          eventId,
          items.map((i) => ({ tierId: i.tierId, quantity: i.quantity })),
          { reference, provider: "paystack" },
        );
        const promoCode = metadata.promoCode ? String(metadata.promoCode) : null;
        const discountCents = Number(metadata.discountCents ?? 0);
        if (promoCode) {
          getDb().prepare("UPDATE orders SET promo_code = ?, discount_cents = ? WHERE id = ?").run(promoCode, discountCents, order.orderId);
          incrementPromoUse(promoCode);
        }
        sendTicketEmail({
          to: buyerEmail,
          buyerName,
          eventTitle: String(metadata.eventTitle ?? "Event"),
          eventStartsAt: String(metadata.eventStartsAt ?? new Date().toISOString()),
          venue: String(metadata.venue ?? ""),
          reference: order.reference,
          tickets: order.tickets.map((t) => ({ code: t.code, tierName: t.tierName })),
        }).catch(() => {});
      } catch (err) {
        console.error("[webhook] finalize failed", err);
      }
    }
  }

  return NextResponse.json({ received: true });
}
