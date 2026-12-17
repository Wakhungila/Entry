import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { describeBlock, findEmailBlock, findUserBlock } from "@/lib/access";
import { createOrder } from "@/lib/db";
import { paystackConfigured } from "@/lib/paystack";
import { validateCheckoutItems, validateEmail } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to complete your order.", 401);
  if (paystackConfigured()) return jsonError("Use the payment checkout flow.", 403);

  const userBlock = findUserBlock(user.id, user.email);
  if (userBlock) return jsonError(describeBlock(userBlock), 403);

  const body = await readJsonBody(request);
  if (!body) return jsonError("Checkout details are missing.");

  const eventId = typeof body.eventId === "string" ? body.eventId : "";
  if (!eventId) return jsonError("Choose an event.");
  const buyerName = typeof body.buyerName === "string" ? body.buyerName.trim() : "";
  if (buyerName.length < 2 || buyerName.length > 80) return jsonError("Enter the ticket holder's full name.");
  const buyerEmail = typeof body.buyerEmail === "string" ? body.buyerEmail.trim().toLowerCase() : "";
  if (!validateEmail(buyerEmail)) return jsonError("Enter a valid email address.");

  const emailBlock = findEmailBlock(buyerEmail);
  if (emailBlock) return jsonError("Tickets cannot be sent to this email address.", 403);

  const items = validateCheckoutItems(body.items);
  if (!items.ok) return jsonError(items.error);

  const merchSelections = Array.isArray(body.merch) ? body.merch : [];
  const donationCents = typeof body.donationCents === "number" && body.donationCents >= 0 ? Math.round(body.donationCents) : 0;
  const db = (await import("@/lib/db")).getDb();
  const addons: { merchItemId?: string; name: string; quantity: number; unitPriceCents: number }[] = [];
  for (const sel of merchSelections) {
    if (!sel || typeof sel !== "object") continue;
    const merchItemId = typeof sel.merchItemId === "string" ? sel.merchItemId : "";
    const quantity = typeof sel.quantity === "number" ? sel.quantity : Number(sel.quantity);
    if (!merchItemId || !Number.isInteger(quantity) || quantity < 1) continue;
    const m = db.prepare("SELECT id, name, price_cents, stock FROM merch_items WHERE id = ? AND event_id = ?").get(merchItemId, eventId) as
      | { id: string; name: string; price_cents: number; stock: number }
      | undefined;
    if (!m) continue;
    addons.push({ merchItemId: m.id, name: m.name, quantity, unitPriceCents: m.price_cents });
  }

  try {
    const order = createOrder(user.id, buyerName, buyerEmail, eventId, items.data, undefined, { addons, donationCents });
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
