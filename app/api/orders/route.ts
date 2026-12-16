import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { describeBlock, findEmailBlock, findUserBlock } from "@/lib/access";
import { createOrder } from "@/lib/db";
import { validateCheckoutItems, validateEmail } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to complete your order.", 401);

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

  try {
    const order = createOrder(user.id, buyerName, buyerEmail, eventId, items.data);
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
