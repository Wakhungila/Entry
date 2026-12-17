import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createResaleListing, getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const db = getDb();
  const owner = db.prepare("SELECT o.user_id FROM tickets t JOIN orders o ON o.id = t.order_id WHERE t.id = ?").get(id) as { user_id: string | null } | undefined;
  if (!owner || owner.user_id !== user.id) return jsonError("You do not have access to this ticket.", 403);
  const body = await readJsonBody(request);
  const priceCents = typeof body?.priceCents === "number" ? body.priceCents : Number(body?.priceCents);
  if (!Number.isFinite(priceCents) || priceCents < 0) return jsonError("Valid price is required.");
  if (!Number.isInteger(priceCents)) return jsonError("Price must be whole cents.");
  try {
    const result = createResaleListing(id, user.id, Math.round(priceCents));
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}