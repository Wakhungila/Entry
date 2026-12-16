import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { storeChallenge, findPasskeysByUser } from "@/lib/db";
import { webauthnContext } from "@/lib/webauthn";
import { randomBytes } from "node:crypto";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);

  const { rpId, origin } = webauthnContext(request);
  const RP_NAME = "Entry";
  const existing = findPasskeysByUser(user.id);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: rpId,
    userName: user.email || user.id,
    userDisplayName: user.name,
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.credentialId, type: "public-key" as const })),
    authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
  });

  const token = randomBytes(16).toString("hex");
  storeChallenge(token, user.id, options.challenge, "register", new Date(Date.now() + 5 * 60_000).toISOString());

  return NextResponse.json({ options, challengeToken: token });
}