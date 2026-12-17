import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createResaleListing } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const body = await readJsonBody(request);
  const priceCents = typeof body?.priceCents === "number" ? body.priceCents : Number(body?.priceCents);
  if (!Number.isFinite(priceCents) || priceCents < 0) return jsonError("Valid price is required.");
  try {
    const result = createResaleListing(id, user.id, Math.round(priceCents));
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}