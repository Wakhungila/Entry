import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { describeBlock, findEmailBlock, findUserBlock } from "@/lib/access";
import { getDb, isPhoneVerified, getFraudScore } from "@/lib/db";
import { initializeTransaction, paystackConfigured } from "@/lib/paystack";
import { validateCheckoutItems, validateEmail } from "@/lib/validate";
import { validatePromoCode } from "@/lib/promo";
import { feeFor } from "@/lib/format";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (user && !rateLimit(`checkout:${user.id}`, 20, 60_000)) {
    return jsonError("Too many checkout attempts. Try again in a minute.", 429);
  }
  if (!user) return jsonError("Sign in to complete your order.", 401);

  const userBlock = findUserBlock(user.id, user.email);
  if (userBlock) return jsonError(describeBlock(userBlock), 403);

  if (!paystackConfigured()) return jsonError("Payments are not configured.", 503);

  const body = await readJsonBody(request);
  if (!body) return jsonError("Checkout details are missing.");
  const eventId = typeof body.eventId === "string" ? body.eventId : "";
  if (!eventId) return jsonError("Choose an event.");
  const buyerName = typeof body.buyerName === "string" ? body.buyerName.trim() : "";
  if (buyerName.length < 2 || buyerName.length > 80) return jsonError("Enter the ticket holder's full name.");
  const buyerEmail = typeof body.buyerEmail === "string" ? body.buyerEmail.trim().toLowerCase() : "";
  // Basic fraud velocity check
  try {
    const db = getDb();
    const recent = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE buyer_email = ? AND created_at > datetime('now','-1 hour')").get(buyerEmail) as { c: number };
    if (recent.c > 10) {
      db.prepare("INSERT INTO fraud_flags (id, user_id, reason, created_at) VALUES (?, ?, ?, ?)").run(`ff_${Date.now()}`, user?.id ?? null, "high_velocity_checkout", new Date().toISOString());
    }
  } catch {}
  if (!validateEmail(buyerEmail)) return jsonError("Enter a valid email address.");
  if (getFraudScore(buyerEmail) > 5) return jsonError("Checkout blocked for security review.", 403);
  const emailBlock = findEmailBlock(buyerEmail);
  if (emailBlock) return jsonError("Tickets cannot be sent to this email address.", 403);

  const items = validateCheckoutItems(body.items);
  if (!items.ok) return jsonError(items.error);
  const promoCode = typeof body.promoCode === "string" ? body.promoCode.trim() : "";
  const merchSelections = Array.isArray(body.merch) ? body.merch : [];
  const donationCents = typeof body.donationCents === "number" && body.donationCents >= 0 ? Math.round(body.donationCents) : 0;

  try {
    const db = getDb();
    const event = db.prepare("SELECT id, title, status, sales_paused, starts_at, ends_at, venue FROM events WHERE id = ?").get(eventId) as
      | { id: string; title: string; status: string; sales_paused: number; starts_at: string; ends_at: string; venue: string }
      | undefined;
    if (!event || event.status !== "published") throw new Error("This event is not available.");
    if (new Date(event.ends_at).getTime() <= Date.now()) throw new Error("Ticket sales for this event have closed.");
    if (event.sales_paused) throw new Error("Ticket sales are paused by the organizer.");

    let subtotal = 0;
    const resolved: { tierId: string; tierName: string; quantity: number; priceCents: number }[] = [];
    for (const item of items.data) {
      const tier = db.prepare("SELECT * FROM tiers WHERE id = ? AND event_id = ?").get(item.tierId, eventId) as
        | { id: string; name: string; price_cents: number; quantity: number; sold: number; bundle_size: number; comp_sold: number }
        | undefined;
      if (!tier) throw new Error("One of the selected ticket types no longer exists.");
      const bundleSize = tier.bundle_size ?? 1;
      const capacity = tier.quantity * bundleSize;
      const remaining = Math.max(0, Math.floor((capacity - tier.sold - (tier.comp_sold ?? 0)) / bundleSize));
      if (item.quantity > remaining) {
        throw new Error(remaining === 0 ? `${tier.name} is sold out.` : `Only ${remaining} ${tier.name} tickets left.`);
      }
      subtotal += tier.price_cents * item.quantity;
      resolved.push({ tierId: tier.id, tierName: tier.name, quantity: item.quantity, priceCents: tier.price_cents });
    }
    if (subtotal > 0 && !isPhoneVerified(user.id)) {
      return jsonError("Verify your phone number before buying paid tickets.", 403);
    }

    const resolvedMerch: { merchItemId: string; name: string; quantity: number; unitPriceCents: number }[] = [];
    let merchSubtotal = 0;
    for (const sel of merchSelections) {
      if (!sel || typeof sel !== "object") continue;
      const merchItemId = typeof sel.merchItemId === "string" ? sel.merchItemId : "";
      const quantity = typeof sel.quantity === "number" ? sel.quantity : Number(sel.quantity);
      if (!merchItemId || !Number.isInteger(quantity) || quantity < 1) continue;
      const m = db.prepare("SELECT id, name, price_cents, stock FROM merch_items WHERE id = ? AND event_id = ?").get(merchItemId, eventId) as
        | { id: string; name: string; price_cents: number; stock: number }
        | undefined;
      if (!m) throw new Error("A selected merch item no longer exists.");
      if (quantity > m.stock) throw new Error(`Only ${m.stock} of ${m.name} left.`);
      resolvedMerch.push({ merchItemId: m.id, name: m.name, quantity, unitPriceCents: m.price_cents });
      merchSubtotal += m.price_cents * quantity;
    }
    const feeCents = feeFor(subtotal + merchSubtotal);
    let discountCents = 0;
    let appliedPromo: string | null = null;
    if (promoCode) {
      const promo = validatePromoCode(promoCode, eventId);
      if (!promo) throw new Error("Invalid or expired promo code.");
      discountCents = Math.min(promo.discountCents(subtotal + feeCents), subtotal + feeCents);
      appliedPromo = promo.code;
    }
    const totalCents = Math.max(0, subtotal + merchSubtotal + donationCents + feeCents - discountCents);

    const reference = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const result = await initializeTransaction({
      email: buyerEmail,
      amountCents: totalCents,
      reference,
      callbackUrl: `${baseUrl}/checkout/success?reference=${reference}`,
      metadata: {
        userId: user.id,
        eventId,
        buyerName,
        buyerEmail,
        eventTitle: event.title,
        eventStartsAt: event.starts_at,
        venue: event.venue,
        promoCode: appliedPromo,
        discountCents,
        items: resolved,
        merch: resolvedMerch,
        donationCents,
      },
    });
    if (!result) throw new Error("Could not initialize payment.");

    return NextResponse.json({ url: result.authorizationUrl, reference: result.reference }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout failed.";
    return jsonError(message, 400);
  }
}
