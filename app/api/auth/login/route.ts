import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { describeBlock, findUserBlock } from "@/lib/access";
import { createSession, findUserByEmail } from "@/lib/db";
import { verifyPassword } from "@/lib/security";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!rateLimit(`login:${clientIp(request)}`, 10, 60_000)) {
    return jsonError("Too many attempts. Try again in a minute.", 429);
  }
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter your email and password.");
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return jsonError("Enter your email and password.");

  const user = findUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return jsonError("That email and password do not match.", 401);
  }

  const block = findUserBlock(user.id, user.email);
  if (block) return jsonError(`${describeBlock(block)} Contact the site admin if you think this is a mistake.`, 403);

  const token = createSession(user.id);
  const response = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  attachSessionCookie(response, token);
  return response;
}
