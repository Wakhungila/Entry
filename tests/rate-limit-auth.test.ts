import { describe, it, expect, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

import { POST as otpVerify } from "@/app/api/auth/otp/verify/route";
import { POST as passkeyLoginOptions } from "@/app/api/auth/passkey/login/options/route";

function reqJson(url: string, body: unknown, ip: string) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

describe("per-account rate limiting", () => {
  it("limits OTP verify attempts per identifier", async () => {
    const email = `acct_${Date.now()}@example.com`;
    const ip = "10.50.50.50";
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const res = await otpVerify(reqJson("http://localhost/api/auth/otp/verify", { identifier: email, code: "000000" }, ip));
      lastStatus = res.status;
      if (res.status === 429) break;
    }
    expect(lastStatus).toBe(429);
  });

  it("limits passkey login options per IP", async () => {
    const ip = "10.60.60.60";
    let lastStatus = 0;
    for (let i = 0; i < 21; i++) {
      const res = await passkeyLoginOptions(new Request("http://localhost/api/auth/passkey/login/options", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": ip } }));
      lastStatus = res.status;
      if (res.status === 429) break;
    }
    expect(lastStatus).toBe(429);
  });
});