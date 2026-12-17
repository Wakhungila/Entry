import { describe, it, expect, beforeAll, vi } from "vitest";

// Mock next/headers so passkey routes can resolve a session.
let currentToken: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "entry_session" && currentToken ? { value: currentToken } : undefined,
  }),
}));

// Make OTP codes deterministic so verify tests can use "123456".
vi.mock("@/lib/otp", async () => {
  const actual = await vi.importActual<typeof import("@/lib/otp")>("@/lib/otp");
  return { ...actual, generateOtpCode: () => "123456" };
});

import { getDb, createSession } from "@/lib/db";
import { hashOtp } from "@/lib/otp";
import { POST as otpRequest } from "@/app/api/auth/otp/request/route";
import { POST as otpVerify } from "@/app/api/auth/otp/verify/route";
import { POST as passkeyRegisterOptions } from "@/app/api/auth/passkey/register/options/route";
import { POST as passkeyLoginOptions } from "@/app/api/auth/passkey/login/options/route";

function reqJson(url: string, body: unknown, ip: string) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function seedOtp(identifier: string, code: string, expiresAt: string, attempts = 0, usedAt: string | null = null, purpose = "signin") {
  const db = getDb();
  const id = `otp_${Math.random().toString(36).slice(2)}`;
  db.prepare(
    "INSERT INTO otp_codes (id, identifier, code_hash, purpose, expires_at, used_at, attempts, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(id, identifier.trim().toLowerCase(), hashOtp(code), purpose, expiresAt, usedAt, attempts, new Date().toISOString());
  return id;
}

beforeAll(() => {
  process.env.PAYSTACK_MOCK = "1";
  process.env.PAYSTACK_SECRET_KEY = "";
  process.env.SENDY_API_KEY = "";
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
});

describe("OTP request", () => {
  it("returns 400 for an invalid identifier", async () => {
    const res = await otpRequest(reqJson("http://localhost/api/auth/otp/request", { identifier: "not-an-email" }, "10.1.1.1"));
    expect(res.status).toBe(400);
  });

  it("creates an OTP row for a valid email", async () => {
    const email = `req_${Date.now()}@example.com`;
    const res = await otpRequest(reqJson("http://localhost/api/auth/otp/request", { identifier: email }, "10.1.2.1"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.channel).toBe("email");
    const row = getDb().prepare("SELECT COUNT(*) AS c FROM otp_codes WHERE identifier = ?").get(email.toLowerCase()) as { c: number };
    expect(row.c).toBe(1);
  });

  it("enforces per-identifier limit of 3 per 15 minutes", async () => {
    const email = `limit_${Date.now()}@example.com`;
    const ip = "10.2.2.2";
    for (let i = 0; i < 3; i++) {
      const res = await otpRequest(reqJson("http://localhost/api/auth/otp/request", { identifier: email }, ip));
      expect(res.status).toBe(200);
    }
    const res = await otpRequest(reqJson("http://localhost/api/auth/otp/request", { identifier: email }, ip));
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(String(data.error)).toContain("Too many codes");
  });

  it("enforces the IP rate limit", async () => {
    const ip = "10.3.3.3";
    for (let i = 0; i < 10; i++) {
      const email = `ip_${Date.now()}_${i}@example.com`;
      const res = await otpRequest(reqJson("http://localhost/api/auth/otp/request", { identifier: email }, ip));
      expect(res.status).toBe(200);
    }
    const res = await otpRequest(reqJson("http://localhost/api/auth/otp/request", { identifier: `ip_extra_${Date.now()}@example.com` }, ip));
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(String(data.error)).toContain("Too many requests");
  });
});

describe("OTP verify", () => {
  it("rejects an expired code", async () => {
    const email = `exp_${Date.now()}@example.com`;
    const past = new Date(Date.now() - 60_000).toISOString();
    seedOtp(email, "123456", past);
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "123456" }, "10.4.4.4"));
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(String(data.error)).toContain("expired");
  });

  it("rejects when max attempts reached", async () => {
    const email = `max_${Date.now()}@example.com`;
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    seedOtp(email, "123456", future, 5);
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "123456" }, "10.5.5.5"));
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(String(data.error)).toContain("Too many wrong attempts");
  });

  it("increments attempts on a wrong code", async () => {
    const email = `wrong_${Date.now()}@example.com`;
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    seedOtp(email, "123456", future, 0);
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "000000" }, "10.6.6.6"));
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(String(data.error)).toContain("does not match");
    const row = getDb().prepare("SELECT attempts FROM otp_codes WHERE identifier = ?").get(email.toLowerCase()) as { attempts: number };
    expect(row.attempts).toBe(1);
  });

  it("creates an account on successful verify for a new user", async () => {
    const email = `new_${Date.now()}@example.com`;
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    seedOtp(email, "123456", future, 0);
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "123456", name: "Test User" }, "10.7.7.7"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.user.email).toBe(email.toLowerCase());
    const user = getDb().prepare("SELECT id, name, email_verified FROM users WHERE email = ?").get(email.toLowerCase()) as { id: string; name: string; email_verified: number };
    expect(user).toBeTruthy();
    expect(user.name).toBe("Test User");
    expect(user.email_verified).toBe(1);
    const otp = getDb().prepare("SELECT used_at FROM otp_codes WHERE identifier = ?").get(email.toLowerCase()) as { used_at: string | null };
    expect(otp.used_at).not.toBeNull();
  });

  it("creates an account via phone OTP", async () => {
    const phone = `+1555${Date.now().toString().slice(-7)}`;
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    seedOtp(phone, "123456", future, 0);
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: phone, code: "123456" }, "10.8.8.8"));
    expect(res.status).toBe(200);
    const user = getDb().prepare("SELECT phone, phone_verified FROM users WHERE phone = ?").get(phone.trim()) as { phone: string; phone_verified: number } | undefined;
    expect(user).toBeTruthy();
    expect(user!.phone_verified).toBe(1);
  });

  it("signs in an existing user without creating a duplicate", async () => {
    const email = "maya@entry.demo";
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    seedOtp(email, "123456", future, 0);
    const before = (getDb().prepare("SELECT COUNT(*) AS c FROM users WHERE email = ?").get(email) as { c: number }).c;
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "123456" }, "10.9.9.9"));
    expect(res.status).toBe(200);
    const after = (getDb().prepare("SELECT COUNT(*) AS c FROM users WHERE email = ?").get(email) as { c: number }).c;
    expect(after).toBe(before);
  });

  it("rejects a reused code", async () => {
    const email = `reuse_${Date.now()}@example.com`;
    const future = new Date(Date.now() + 5 * 60_000).toISOString();
    const otpId = seedOtp(email, "123456", future, 0);
    getDb().prepare("UPDATE otp_codes SET used_at = ? WHERE id = ?").run(new Date().toISOString(), otpId);
    const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "123456" }, "10.10.10.10"));
    expect(res.status).toBe(401);
  });

});

describe("passkey options", () => {
  beforeAll(() => {
    const user = getDb().prepare("SELECT id FROM users WHERE id = 'u_maya'").get() as { id: string } | undefined;
    if (!user) throw new Error("seed user missing");
    currentToken = createSession("u_maya");
  });

  it("generates registration options for a signed-in user", async () => {
    const res = await passkeyRegisterOptions(
      new Request("http://localhost/api/auth/passkey/register/options", { method: "POST", headers: { "x-forwarded-for": "10.12.12.12" } }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.options).toBeTruthy();
    expect(data.options.challenge).toBeTruthy();
    expect(typeof data.challengeToken).toBe("string");
  });

  it("returns 401 for registration options when signed out", async () => {
    const saved = currentToken;
    currentToken = null;
    const res = await passkeyRegisterOptions(new Request("http://localhost/api/auth/passkey/register/options", { method: "POST", headers: { "x-forwarded-for": "10.13.13.13" } }));
    expect(res.status).toBe(401);
    currentToken = saved;
  });

  it("generates authentication options without a session", async () => {
    const res = await passkeyLoginOptions(new Request("http://localhost/api/auth/passkey/login/options", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": "10.14.14.14" } }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.options).toBeTruthy();
    expect(data.options.challenge).toBeTruthy();
    expect(typeof data.challengeToken).toBe("string");
  });
});
