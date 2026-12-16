import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { verifyPaystackSignature } from "@/lib/paystack";

describe("paystack signature", () => {
  it("verifies a valid signature", () => {
    const secret = process.env.PAYSTACK_SECRET_KEY ?? "test_secret";
    process.env.PAYSTACK_SECRET_KEY = secret;
    const raw = JSON.stringify({ event: "charge.success", data: { reference: "ref1" } });
    const sig = createHmac("sha512", secret).update(raw).digest("hex");
    expect(verifyPaystackSignature(raw, sig)).toBe(true);
  });

  it("rejects an invalid signature", () => {
    process.env.PAYSTACK_SECRET_KEY = "test_secret";
    expect(verifyPaystackSignature("{}", "bad")).toBe(false);
  });
});
