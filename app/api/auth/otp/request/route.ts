import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { isValidIdentifier, generateOtpCode, hashOtp } from "@/lib/otp";
import { createOtpCode, countRecentOtps } from "@/lib/db";
import { sendOtpEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!rateLimit(`otp-req:${clientIp(request)}`, 10, 60_000)) {
    return jsonError("Too many requests. Try again in a minute.", 429);
  }
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter your email or phone number.");
  const raw = typeof body.identifier === "string" ? body.identifier : (typeof body.email === "string" ? body.email : (typeof body.phone === "string" ? body.phone : ""));
  const parsed = isValidIdentifier(raw);
  if (!parsed) return jsonError("Enter a valid email or phone number.");

  const purpose = typeof body.purpose === "string" ? body.purpose : "signin";
  if (!["signin", "signup", "verify"].includes(purpose)) return jsonError("Invalid purpose.");

  // Rate limit per identifier: max 3 per 15 minutes.
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  if (countRecentOtps(parsed.value, purpose, since) >= 3) {
    return jsonError("Too many codes requested. Try again in 15 minutes.", 429);
  }

  const code = generateOtpCode();
  const hash = hashOtp(code);
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  createOtpCode(parsed.value, hash, purpose, expiresAt);

  const testMode = process.env.ENTRY_TEST_MODE === "1" || process.env.ENTRY_TEST_MODE === "true";
  const emailMock = !process.env.SENDY_API_KEY;
  const smsMock = !process.env.MOBILESASA_TOKEN && !process.env.MOBILESASA_API_TOKEN;
  const mock = parsed.kind === "email" ? emailMock : smsMock;

  if (parsed.kind === "email") {
    if (mock && testMode) {
      console.log(`[otp] email code for ${parsed.value}: ${code}`);
    }
    await sendOtpEmail({ to: parsed.value, code });
  } else {
    if (mock && testMode) {
      console.log(`[otp] sms code for ${parsed.value}: ${code}`);
    }
    await sendSms({ to: parsed.value, message: `Your Entry code is ${code}. It expires in 5 minutes.` });
  }

  // Only expose the mock code when explicitly in test mode, to avoid leaking
  // OTP codes in production responses.
  const exposeCode = mock && testMode;
  return NextResponse.json({ ok: true, channel: parsed.kind, ...(exposeCode ? { code } : {}) });
}