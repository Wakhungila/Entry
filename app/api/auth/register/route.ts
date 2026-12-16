import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { describeBlock, findEmailBlock } from "@/lib/access";
import { createSession, createUser, findUserByEmail } from "@/lib/db";
import { hashPassword } from "@/lib/security";
import { validateEmail } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter your details to create an account.");

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2 || name.length > 60) return jsonError("Enter your full name.");
  if (!validateEmail(email)) return jsonError("Enter a valid email address.");
  if (password.length < 8) return jsonError("Use at least 8 characters for your password.");
  if (password.length > 200) return jsonError("That password is too long.");

  const blockedEmail = findEmailBlock(email);
  if (blockedEmail) return jsonError(describeBlock(blockedEmail), 403);
  if (findUserByEmail(email)) return jsonError("An account with this email already exists. Sign in instead.", 409);

  const user = createUser(name, email, hashPassword(password));
  const token = createSession(user.id);
  const response = NextResponse.json({ user }, { status: 201 });
  attachSessionCookie(response, token);
  return response;
}
