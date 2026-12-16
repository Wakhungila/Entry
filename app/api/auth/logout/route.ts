import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionToken } from "@/lib/auth";
import { deleteSession } from "@/lib/db";

export const runtime = "nodejs";

export async function POST() {
  const token = await getSessionToken();
  if (token) deleteSession(token);
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
