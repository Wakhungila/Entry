import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createReferral, getReferral } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const body = await readJsonBody(request);
  const discountCents = typeof body?.discountCents === "number" ? body.discountCents : 0;
  const commissionCents = typeof body?.commissionCents === "number" ? body.commissionCents : 0;
  try {
    const result = createReferral(user.id, discountCents, commissionCents);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  if (!code) return jsonError("Code is required.");
  const referral = getReferral(code);
  if (!referral) return jsonError("Referral not found.", 404);
  return NextResponse.json({ referral });
}