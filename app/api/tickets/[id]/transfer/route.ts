import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { requestTicketTransfer } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const body = await readJsonBody(request);
  const toEmail = typeof body?.toEmail === "string" ? body.toEmail.trim() : "";
  if (!toEmail) return jsonError("Recipient email is required.");
  try {
    const result = requestTicketTransfer(id, user.id, toEmail);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}