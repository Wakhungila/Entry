import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb, requestTicketTransfer } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await params;
  const db = getDb();
  const owner = db.prepare("SELECT o.user_id FROM tickets t JOIN orders o ON o.id = t.order_id WHERE t.id = ?").get(id) as { user_id: string | null } | undefined;
  if (!owner || owner.user_id !== user.id) return jsonError("You do not have access to this ticket.", 403);
  const body = await readJsonBody(request);
  const toEmail = typeof body?.toEmail === "string" ? body.toEmail.trim() : "";
  if (!toEmail) return jsonError("Recipient email is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) return jsonError("Invalid recipient email.");
  try {
    const result = requestTicketTransfer(id, user.id, toEmail);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}