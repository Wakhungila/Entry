import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { purchaseResaleListing } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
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
    const result = purchaseResaleListing(id, user.id, user.name, user.email, expectedPriceCents);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}