import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { sendTicketEmail } from "@/lib/email";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const result = await sendTicketEmail({
    to: user.email,
    buyerName: user.name,
    eventTitle: "Sendy test",
    eventStartsAt: new Date().toISOString(),
    venue: "Test venue",
    reference: "TEST-REF",
    tickets: [{ code: "TEST-CODE", tierName: "Test tier" }],
  });
  return NextResponse.json(result);
}
