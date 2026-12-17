import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { storeChallenge } from "@/lib/db";
import { webauthnContext } from "@/lib/webauthn";
import { randomBytes } from "node:crypto";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!rateLimit(`passkey-login-opts:${clientIp(request)}`, 20, 60_000)) {
    return jsonError("Too many requests. Try again in a minute.", 429);
  }
  const { rpId } = webauthnContext(request);
  const options = await generateAuthenticationOptions({
    rpID: rpId,
    userVerification: "preferred",
    allowCredentials: [],
  });
  const token = randomBytes(16).toString("hex");
  storeChallenge(token, null, options.challenge, "login", new Date(Date.now() + 5 * 60_000).toISOString());
  return NextResponse.json({ options, challengeToken: token });
}