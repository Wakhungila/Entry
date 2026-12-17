import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { findPasskeysByUser } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to view passkeys.", 401);
  const passkeys = findPasskeysByUser(user.id).map((p) => ({
    id: p.id,
    transports: p.transports,
  }));
  return NextResponse.json({ passkeys });
}
