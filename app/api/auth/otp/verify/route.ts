import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { isValidIdentifier, verifyOtp } from "@/lib/otp";
import { findLatestOtp, markOtpUsed, incrementOtpAttempts } from "@/lib/db";
import { findUserByEmail, findUserByPhone, findUserContactsByIdentifier, createUserPasswordless, markEmailVerified, markPhoneVerified, createSession, logAudit } from "@/lib/db";
import { describeBlock, findUserBlock, findEmailBlock } from "@/lib/access";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!rateLimit(`otp-verify:${clientIp(request)}`, 20, 60_000)) {
    return jsonError("Too many attempts. Try again in a minute.", 429);
  }
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter your code.");
  const raw = typeof body.identifier === "string" ? body.identifier : (typeof body.email === "string" ? body.email : (typeof body.phone === "string" ? body.phone : ""));
  const parsed = isValidIdentifier(raw);
  if (!parsed) return jsonError("Enter a valid email or phone number.");
  if (!rateLimit(`otp-verify:acct:${parsed.value}`, 10, 60_000)) {
    return jsonError("Too many attempts for this account. Try again in a minute.", 429);
  }
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!/^[0-9]{6}$/.test(code)) return jsonError("Enter the 6-digit code.");

  const purpose = typeof body.purpose === "string" ? body.purpose : "signin";
  // Cross-channel: a code requested on one of the user's identifiers can be
  // verified using any other identifier linked to the same account.
  const contacts = findUserContactsByIdentifier(parsed.value);
  const candidates = [parsed.value];
  if (contacts) {
    if (contacts.email) candidates.push(contacts.email);
    if (contacts.phone) candidates.push(contacts.phone);
  }
  let otp: ReturnType<typeof findLatestOtp> = null;
  for (const c of candidates) {
    const found = findLatestOtp(c, purpose);
    if (found && !found.usedAt) { otp = found; break; }
  }
  if (!otp || otp.usedAt) return jsonError("That code is not valid. Request a new one.", 401);
  if (new Date(otp.expiresAt) < new Date()) return jsonError("That code has expired. Request a new one.", 401);
  if (otp.attempts >= 5) return jsonError("Too many wrong attempts. Request a new code.", 429);

  if (!verifyOtp(code, otp.codeHash)) {
    incrementOtpAttempts(otp.id);
    return jsonError("That code does not match.", 401);
  }
  markOtpUsed(otp.id);

  // Find existing user.
  let user: { id: string; name: string; email: string; role: string } | null =
    parsed.kind === "email" ? findUserByEmail(parsed.value) : findUserByPhone(parsed.value);

  if (!user) {
    // Create account. Need name for signup; fallback to identifier.
    const name = typeof body.name === "string" && body.name.trim().length >= 2 ? body.name.trim() : (parsed.kind === "email" ? parsed.value.split("@")[0] : "New user");
    // Block checks.
    if (parsed.kind === "email") {
      const blockedEmail = findEmailBlock(parsed.value);
      if (blockedEmail) return jsonError(describeBlock(blockedEmail), 403);
    }
    user = createUserPasswordless({ name, email: parsed.kind === "email" ? parsed.value : "", phone: parsed.kind === "phone" ? parsed.value : "" });
    if (parsed.kind === "email") markEmailVerified(user.id);
    if (parsed.kind === "phone") markPhoneVerified(user.id, parsed.value);
  } else {
    // Block checks.
    const block = findUserBlock(user.id, user.email);
    if (block) return jsonError(`${describeBlock(block)} Contact the site admin if you think this is a mistake.`, 403);
    // Mark verified on successful OTP.
    if (parsed.kind === "email") markEmailVerified(user.id);
    if (parsed.kind === "phone") markPhoneVerified(user.id, parsed.value);
  }

  const token = createSession(user.id);
  if (user.role === "admin") {
    logAudit({ actorId: user.id, actorName: user.name, action: "auth.admin_signin", targetType: "user", targetId: user.id, details: "otp", ip: clientIp(request) });
  }
  const response = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  attachSessionCookie(response, token);
  return response;
}