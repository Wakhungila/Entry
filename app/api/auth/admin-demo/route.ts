import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { describeBlock, findUserBlock } from "@/lib/access";
import { createSession, findUserByEmail } from "@/lib/db";

export const runtime = "nodejs";

async function signIn() {
  const user = findUserByEmail("admin@entry.demo");
  if (!user) return { error: jsonError("The admin demo account is not available.", 500) };
  const block = findUserBlock(user.id, user.email);
  if (block) return { error: jsonError(describeBlock(block), 403) };
  const token = createSession(user.id);
  return { user, token };
}

export async function POST() {
  const result = await signIn();
  if ("error" in result) return result.error;
  const response = NextResponse.json({ user: { id: result.user.id, name: result.user.name, email: result.user.email, role: result.user.role } });
  attachSessionCookie(response, result.token);
  return response;
}

export async function GET() {
  const result = await signIn();
  if ("error" in result) return result.error;
  const response = NextResponse.redirect(new URL("/admin", process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"));
  attachSessionCookie(response, result.token);
  return response;
}