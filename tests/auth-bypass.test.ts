import { describe, it, expect, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));

import { POST as demoPost } from "@/app/api/auth/demo/route";
import { POST as adminDemoPost } from "@/app/api/auth/admin-demo/route";
import { POST as passkeyRegisterOptions } from "@/app/api/auth/passkey/register/options/route";

function req(ip: string) {
  return new Request("http://localhost/api", { method: "POST", headers: { "x-forwarded-for": ip } });
}

describe("demo routes", () => {
  it("blocks the user demo route in production", async () => {
    const previous = process.env.NODE_ENV;
    (process.env as { NODE_ENV?: string }).NODE_ENV = "production";
    const res = await demoPost();
    (process.env as { NODE_ENV?: string }).NODE_ENV = previous;
    expect(res!.status).toBe(404);
  });

  it("blocks the admin demo route in production", async () => {
    const previous = process.env.NODE_ENV;
    (process.env as { NODE_ENV?: string }).NODE_ENV = "production";
    const res = await adminDemoPost();
    (process.env as { NODE_ENV?: string }).NODE_ENV = previous;
    expect(res!.status).toBe(404);
  });
});

describe("passkey access", () => {
  it("requires a session for registration options", async () => {
    const res = await passkeyRegisterOptions(req("10.90.90.90"));
    expect(res.status).toBe(401);
  });
});