import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { transferTicket } from "@/lib/db";
import { sendTicketEmail } from "@/lib/email";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to transfer a ticket.", 401);
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter the recipient details.");
  const toEmail = typeof body.toEmail === "string" ? body.toEmail.trim() : "";
  const toName = typeof body.toName === "string" ? body.toName.trim() : "";
  if (!toEmail) return jsonError("Enter the recipient email.");
  try {
    const result = transferTicket(id, user.id, toEmail, toName);
    if (!result) return jsonError("Ticket not found.", 404);
    return NextResponse.json({ ok: true, code: result.code });
  } catch (error) {
    return handleRouteError(error);
  }
}
