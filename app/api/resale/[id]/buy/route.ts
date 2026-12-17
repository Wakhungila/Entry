import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { purchaseResaleListing } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const body = await readJsonBody(request);
  const expectedPriceCents =
    body && typeof body.expectedPriceCents === "number" ? body.expectedPriceCents : undefined;
  try {
    const result = purchaseResaleListing(id, user.id, user.name, user.email, expectedPriceCents);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}