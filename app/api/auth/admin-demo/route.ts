import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { describeBlock, findUserBlock } from "@/lib/access";
import { createSession, findUserByEmail, logAudit } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

async function signIn() {
  const user = findUserByEmail("admin@entry.demo");
  if (!user) return { error: jsonError("The admin demo account is not available.", 500) };
  const block = findUserBlock(user.id, user.email);
  if (block) return { error: jsonError(describeBlock(block), 403) };
  const token = createSession(user.id);
  logAudit({ actorId: user.id, actorName: user.name, action: "auth.admin_signin", targetType: "user", targetId: user.id, details: "demo", ip: "" });
  return { user, token };
}

export async function POST() {
  if (process.env.NODE_ENV === "production") return jsonError("Not available.", 404);
  const result = await signIn();
  if ("error" in result) return result.error;
  const response = NextResponse.json({ user: { id: result.user.id, name: result.user.name, email: result.user.email, role: result.user.role } });
  attachSessionCookie(response, result.token);
  return response;
}

