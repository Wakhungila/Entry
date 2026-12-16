import { describe, it, expect, beforeAll, vi } from "vitest";
import { getDb } from "@/lib/db";
import { createOrder, applyRefund } from "@/lib/db";
import { initializeTransaction, refundTransaction, verifyPaystackSignature, paystackMockMode } from "@/lib/paystack";
import { POST as webhookPost } from "@/app/api/webhooks/paystack/route";

beforeAll(() => {
  process.env.PAYSTACK_MOCK = "1";
  process.env.PAYSTACK_SECRET_KEY = "";
  process.env.SENDY_API_KEY = "";
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
});

describe("e2e payment flow (mock paystack)", () => {
  it("mock mode is active", () => {
    expect(paystackMockMode()).toBe(true);
  });

  it("initializes a transaction without network", async () => {
    const res = await initializeTransaction({
      email: "buyer@example.com",
      amountCents: 5000,
      reference: "ref_init_1",
      callbackUrl: "http://localhost:3000/checkout/success?reference=ref_init_1",
      metadata: {},
    });
    expect(res).not.toBeNull();
    expect(res?.authorizationUrl).toContain("ref_init_1");
  });

  it("verifies a webhook signature in mock mode", () => {
    expect(verifyPaystackSignature("{}", null)).toBe(true);
  });

  it("finalizes an order via webhook charge.success", async () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const ref = `ref_wh_${Date.now()}`;

    const payload = {
      event: "charge.success",
      data: {
        reference: ref,
        amount: 5000,
        metadata: {
          userId: "u_maya",
          eventId: event.id,
          buyerName: "Maya",
          buyerEmail: "maya@entry.demo",
          eventTitle: "Test Event",
          eventStartsAt: new Date().toISOString(),
          venue: "Test Venue",
          promoCode: null,
          discountCents: 0,
          items: [{ tierId: tier.id, quantity: 1 }],
        },
      },
    };
    const raw = JSON.stringify(payload);
    const req = new Request("http://localhost:3000/api/webhooks/paystack", {
      method: "POST",
      headers: { "x-paystack-signature": "mock", "content-type": "application/json" },
      body: raw,
    });
    const res = await webhookPost(req);
    expect(res.status).toBe(200);

    const order = db.prepare("SELECT id, reference FROM orders WHERE paystack_reference = ?").get(ref) as { id: string; reference: string } | undefined;
    expect(order).toBeTruthy();
    const tickets = db.prepare("SELECT id, code FROM tickets WHERE order_id = ?").all(order!.id) as { id: string; code: string }[];
    expect(tickets.length).toBe(1);
  });

  it("refunds via mock provider and applyRefund", async () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }], { reference: `ref_refund_${Date.now()}` });
    const ok = await refundTransaction(order.reference, order.totalCents);
    expect(ok).toBe(true);
    const res = applyRefund(order.orderId, order.totalCents, [order.tickets[0].id]);
    expect(res.status).toBe("refunded");
  });
});
