import { NextResponse } from "next/server";
import { verifyPaystackSignature, paystackConfigured, verifyTransaction, paystackMockMode } from "@/lib/paystack";
import { createOrder } from "@/lib/db";
import { getDb } from "@/lib/db";
import { sendTicketEmail } from "@/lib/email";
import { incrementPromoUse } from "@/lib/promo";
import { flagFraud } from "@/lib/db";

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

    // Idempotency: skip already-processed charge.success events.
    try {
      const existing = getDb()
        .prepare("SELECT id FROM webhook_events WHERE provider = ? AND reference = ? AND event_type = ?")
        .get("paystack", reference, "charge.success") as { id: string } | undefined;
      if (existing) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    } catch {}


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
    const merch = Array.isArray(metadata.merch) ? (metadata.merch as { merchItemId: string; name: string; quantity: number; unitPriceCents: number }[]) : [];
    const donationCents = Number(metadata.donationCents ?? 0);
    // Amount check against DB tiers.
    let expectedTotal = 0;
    try {
      const { getDb } = await import("@/lib/db");
      const db = getDb();
      for (const it of items) {
        const tier = db.prepare("SELECT price_cents FROM tiers WHERE id = ?").get(it.tierId) as { price_cents: number } | undefined;
        if (tier) expectedTotal += tier.price_cents * it.quantity;
      }
      for (const m of merch) {
        expectedTotal += (m.unitPriceCents ?? 0) * (m.quantity ?? 0);
      }
      expectedTotal += donationCents;
      const { feeFor } = await import("@/lib/format");
      expectedTotal += feeFor(expectedTotal - donationCents);
    } catch {
      expectedTotal = 0;
    }
    if (verified && expectedTotal > 0 && verified.amount !== expectedTotal) {
      console.error("[webhook] amount mismatch", verified.amount, expectedTotal);
      flagFraud({ email: buyerEmail, ip: "", reason: `Paystack amount mismatch: paid ${verified.amount}, expected ${expectedTotal}`, severity: "high" });
      return NextResponse.json({ received: true });
    }
    const resaleListingId = metadata.resaleListingId ? String(metadata.resaleListingId) : "";
    if (resaleListingId) {
      // Amount check for resale purchases.
      if (verified) {
        try {
          const listing = getDb().prepare("SELECT price_cents FROM resale_listings WHERE id = ?").get(resaleListingId) as { price_cents: number } | undefined;
          if (listing && verified.amount !== listing.price_cents) {
            console.error("[webhook] resale amount mismatch", verified.amount, listing.price_cents);
            flagFraud({ email: buyerEmail, ip: "", reason: `Resale amount mismatch: paid ${verified.amount}, expected ${listing.price_cents}`, severity: "high" });
            return NextResponse.json({ received: true });
          }
        } catch {}
      }
      try {
        const { finalizeResalePurchase } = await import("@/lib/db");
        await finalizeResalePurchase(reference);
        try {
          const { newId } = await import("@/lib/security");
          getDb().prepare("INSERT OR IGNORE INTO webhook_events (id, provider, event_type, reference, processed_at) VALUES (?, ?, ?, ?, ?)").run(newId("wh"), "paystack", "charge.success", reference, new Date().toISOString());
        } catch {}
      } catch (err) {
        console.error("[webhook] resale finalize failed", err);
      }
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
          {
            addons: merch.map((m) => ({ merchItemId: m.merchItemId, name: m.name, quantity: m.quantity, unitPriceCents: m.unitPriceCents })),
            donationCents,
          },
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
        try {
          const { newId } = await import("@/lib/security");
          getDb()
            .prepare("INSERT OR IGNORE INTO webhook_events (id, provider, event_type, reference, processed_at) VALUES (?, ?, ?, ?, ?)")
            .run(newId("wh"), "paystack", "charge.success", reference, new Date().toISOString());
        } catch {}
      } catch (err) {
        console.error("[webhook] finalize failed", err);
      }
    }
  }

  return NextResponse.json({ received: true });
}
