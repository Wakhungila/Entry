import { NextResponse } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { storeChallenge } from "@/lib/db";
import { webauthnContext } from "@/lib/webauthn";
import { randomBytes } from "node:crypto";

export const runtime = "nodejs";

export async function POST(request: Request) {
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