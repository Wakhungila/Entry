import { describe, it, expect, beforeAll, vi } from "vitest";

let currentToken: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "entry_session" && currentToken ? { value: currentToken } : undefined,
  }),
}));

vi.mock("@simplewebauthn/server", async () => {
  const actual = await vi.importActual<typeof import("@simplewebauthn/server")>("@simplewebauthn/server");
  return {
    ...actual,
    verifyRegistrationResponse: vi.fn(async () => ({
      verified: true,
      registrationInfo: {
        credential: {
          id: "cred_test_1",
          publicKey: new Uint8Array([1, 2, 3, 4]),
          counter: 0,
          transports: ["internal"],
        },
        credentialDeviceType: "singleDevice",
        credentialBackedUp: false,
      },
    })),
    verifyAuthenticationResponse: vi.fn(async () => ({
      verified: true,
      authenticationInfo: { newCounter: 7 },
    })),
  };
});

import { getDb, createSession, storeChallenge, createPasskey, findPasskeyByCredentialId, updatePasskeyCounter } from "@/lib/db";
import { POST as registerVerify } from "@/app/api/auth/passkey/register/verify/route";
import { POST as loginVerify } from "@/app/api/auth/passkey/login/verify/route";
import { verifyRegistrationResponse, verifyAuthenticationResponse } from "@simplewebauthn/server";

function reqJson(url: string, body: unknown, ip: string) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

beforeAll(() => {
  process.env.PAYSTACK_MOCK = "1";
  process.env.PAYSTACK_SECRET_KEY = "";
  process.env.SENDY_API_KEY = "";
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
});

describe("passkey verify error paths", () => {
  it("register verify returns 401 when signed out", async () => {
    const res = await registerVerify(reqJson("http://localhost/api/auth/passkey/register/verify", { challengeToken: "nope", response: {} }, "10.20.20.20"));
    expect(res.status).toBe(401);
  });

  it("register verify returns 401 for a missing challenge token", async () => {
    const user = getDb().prepare("SELECT id FROM users WHERE id = 'u_maya'").get() as { id: string } | undefined;
    if (!user) throw new Error("seed user missing");
    currentToken = createSession("u_maya");
    const res = await registerVerify(reqJson("http://localhost/api/auth/passkey/register/verify", { challengeToken: "", response: {} }, "10.21.21.21"));
    expect(res.status).toBe(401);
    currentToken = null;
  });

  it("login verify returns 401 for a missing challenge token", async () => {
    const res = await loginVerify(reqJson("http://localhost/api/auth/passkey/login/verify", { challengeToken: "", response: { id: "cred_x" } }, "10.22.22.22"));
    expect(res.status).toBe(401);
  });

  it("login verify returns 401 for an unknown credential", async () => {
    const token = `ch_${Date.now()}`;
    storeChallenge(token, null, "challenge123", "login", new Date(Date.now() + 60_000).toISOString());
    const res = await loginVerify(reqJson("http://localhost/api/auth/passkey/login/verify", { challengeToken: token, response: { id: "unknown_cred" } }, "10.23.23.23"));
    expect(res.status).toBe(401);
  });
});

describe("passkey verify success", () => {
  it("registers a passkey for a signed-in user", async () => {
    currentToken = createSession("u_maya");
    const token = `reg_${Date.now()}`;
    storeChallenge(token, "u_maya", "challenge123", "register", new Date(Date.now() + 60_000).toISOString());
    const res = await registerVerify(
      reqJson("http://localhost/api/auth/passkey/register/verify", { challengeToken: token, response: { id: "raw_cred" } }, "10.30.30.30"),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    const pk = findPasskeyByCredentialId("cred_test_1");
    expect(pk).toBeTruthy();
    expect(pk!.userId).toBe("u_maya");
    currentToken = null;
  });

  it("logs in with a stored passkey and updates the counter", async () => {
    // Seed a passkey with counter 0 (if not already present from registration test).
    if (!findPasskeyByCredentialId("cred_test_1")) {
      createPasskey({
        userId: "u_maya",
        credentialId: "cred_test_1",
        publicKey: Buffer.from([1, 2, 3, 4]).toString("base64"),
        counter: 0,
        transports: "internal",
      });
    } else {
      updatePasskeyCounter("cred_test_1", 0);
    }
    const token = `login_${Date.now()}`;
    storeChallenge(token, null, "challenge123", "login", new Date(Date.now() + 60_000).toISOString());
    const res = await loginVerify(
      reqJson("http://localhost/api/auth/passkey/login/verify", { challengeToken: token, response: { id: "cred_test_1" } }, "10.31.31.31"),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.user.id).toBe("u_maya");
    const pk = findPasskeyByCredentialId("cred_test_1");
    expect(pk!.counter).toBe(7);
  });
});

describe("passkey counter mismatch", () => {
  it("returns 401 when the authenticator counter does not increase", async () => {
    // Ensure a passkey exists with counter 5.
    const existing = findPasskeyByCredentialId("cred_test_1");
    if (!existing) {
      createPasskey({
        userId: "u_maya",
        credentialId: "cred_test_1",
        publicKey: Buffer.from([1, 2, 3, 4]).toString("base64"),
        counter: 5,
        transports: "internal",
      });
    } else {
      // bump counter to 5
      updatePasskeyCounter("cred_test_1", 5);
    }
    vi.mocked(verifyAuthenticationResponse).mockImplementationOnce(async () => {
      throw new Error("Response counter value 3 was lower than expected 5");
    });
    const token = `cm_${Date.now()}`;
    storeChallenge(token, null, "challenge123", "login", new Date(Date.now() + 60_000).toISOString());
    const res = await loginVerify(
      reqJson("http://localhost/api/auth/passkey/login/verify", { challengeToken: token, response: { id: "cred_test_1" } }, "10.32.32.32"),
    );
    expect(res.status).toBe(401);
    const pk = findPasskeyByCredentialId("cred_test_1");
    expect(pk!.counter).toBe(5);
  });
});
