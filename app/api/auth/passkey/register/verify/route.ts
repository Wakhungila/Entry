import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { findChallenge, deleteChallenge, createPasskey } from "@/lib/db";
import { webauthnContext } from "@/lib/webauthn";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);

  const body = await readJsonBody(request);
  if (!body) return jsonError("Invalid request.");
  const token = typeof body.challengeToken === "string" ? body.challengeToken : "";
  const ch = token ? findChallenge(token) : null;
  if (!ch || ch.kind !== "register" || ch.userId !== user.id) return jsonError("Challenge expired. Try again.", 401);
  if (new Date(ch.expiresAt) < new Date()) {
    deleteChallenge(token);
    return jsonError("Challenge expired. Try again.", 401);
  }

  const { rpId, origin } = webauthnContext(request);
  try {
    const verification = await verifyRegistrationResponse({
      response: body.response as any,
      expectedChallenge: ch.challenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
    });
    if (!verification.verified || !verification.registrationInfo) {
      return jsonError("Could not verify passkey.", 401);
    }
    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
    createPasskey({
      userId: user.id,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64"),
      counter: credential.counter,
      transports: (credential.transports && credential.transports.length ? credential.transports.join(",") : (body.response as any)?.response?.transports?.join(",") ?? ""),
    });
    deleteChallenge(token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[passkey] register verify failed", error);
    return jsonError("Could not verify passkey.", 401);
  }
}