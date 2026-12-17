import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { addReview, listReviews } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reviews = listReviews(id);
  return NextResponse.json({ reviews });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const body = await readJsonBody(request);
  const rating = typeof body?.rating === "number" ? body.rating : Number(body?.rating);
  const comment = typeof body?.comment === "string" ? body.comment.trim().slice(0, 1000) : "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return jsonError("Rating must be 1-5.");
  try {
    const result = addReview(id, user.id, rating, comment);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}