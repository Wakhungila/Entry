import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { describeBlock, findUserBlock } from "@/lib/access";
import { createSession, findUserByEmail } from "@/lib/db";

export const runtime = "nodejs";

export async function POST() {
  const user = findUserByEmail("admin@entry.demo");
  if (!user) return jsonError("The admin demo account is not available.", 500);
  const block = findUserBlock(user.id, user.email);
  if (block) return jsonError(describeBlock(block), 403);
  const token = createSession(user.id);
  const response = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  attachSessionCookie(response, token);
  return response;
}
