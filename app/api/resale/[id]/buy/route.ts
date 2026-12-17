import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { initiateResalePurchase } from "@/lib/db";
import { initializeTransaction, paystackConfigured } from "@/lib/paystack";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  if (!paystackConfigured()) return jsonError("Payments are not configured.", 503);
  const { id } = await params;
  if (!id) return jsonError("Listing id is required.", 400);
  const body = await readJsonBody(request);
  const expectedPriceCents =
    body && typeof body.expectedPriceCents === "number"
      ? body.expectedPriceCents
      : body && body.expectedPriceCents != null
        ? Number(body.expectedPriceCents)
        : undefined;
  if (expectedPriceCents != null && (!Number.isInteger(expectedPriceCents) || expectedPriceCents < 0)) {
    return jsonError("Expected price must be a non-negative integer.", 400);
  }
  try {
    const result = initiateResalePurchase(id, user.id, user.name, user.email, expectedPriceCents);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const tx = await initializeTransaction({
      email: user.email,
      amountCents: result.priceCents,
      reference: result.reference,
      callbackUrl: `${baseUrl}/checkout/success?reference=${result.reference}`,
      metadata: {
        userId: user.id,
        resaleListingId: id,
        buyerName: user.name,
        buyerEmail: user.email,
      },
    });
    if (!tx) throw new Error("Could not initialize payment.");
    return NextResponse.json({ url: tx.authorizationUrl, reference: tx.reference }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}