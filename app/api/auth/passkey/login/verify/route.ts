import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { attachSessionCookie } from "@/lib/auth";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { findChallenge, deleteChallenge, findPasskeyByCredentialId, updatePasskeyCounter, createSession, findUserById } from "@/lib/db";
import { webauthnContext } from "@/lib/webauthn";
import { describeBlock, findUserBlock } from "@/lib/access";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const { rpId, origin } = webauthnContext(request);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Invalid request.");
  const token = typeof body.challengeToken === "string" ? body.challengeToken : "";
  const ch = token ? findChallenge(token) : null;
  if (!ch || ch.kind !== "login") return jsonError("Challenge expired. Try again.", 401);
  if (new Date(ch.expiresAt) < new Date()) {
    deleteChallenge(token);
    return jsonError("Challenge expired. Try again.", 401);
  }

  const credId = (body.response as any)?.id;
  const pk = credId ? findPasskeyByCredentialId(credId) : null;
  if (!pk) {
    deleteChallenge(token);
    return jsonError("Passkey not recognized.", 401);
  }

  try {
    const verification = await verifyAuthenticationResponse({
      response: body.response as any,
      expectedChallenge: ch.challenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
      credential: {
        id: pk.credentialId,
        publicKey: Buffer.from(pk.publicKey, "base64"),
        counter: pk.counter,
        transports: pk.transports ? (pk.transports.split(",") as any) : undefined,
      },
    });
    if (!verification.verified) {
      deleteChallenge(token);
      return jsonError("Could not verify passkey.", 401);
    }
    updatePasskeyCounter(pk.credentialId, verification.authenticationInfo.newCounter);

    const user = findUserById(pk.userId);
    if (!user) {
      deleteChallenge(token);
      return jsonError("Account not found.", 404);
    }
    const block = findUserBlock(user.id, user.email);
    if (block) {
      deleteChallenge(token);
      return jsonError("Access blocked.", 403);
    }
    deleteChallenge(token);
    const sessionToken = createSession(user.id);
    const response = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
    attachSessionCookie(response, sessionToken);
    return response;
  } catch (error) {
    console.error("[passkey] login verify failed", error);
    deleteChallenge(token);
    return jsonError("Could not verify passkey.", 401);
  }
}