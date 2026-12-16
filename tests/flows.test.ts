import { describe, it, expect, beforeAll } from "vitest";
import { getDb } from "@/lib/db";
import { createOrder, checkInTicket, getWalletOrders, applyRefund } from "@/lib/db";
import { createAccessRule, findUserBlock } from "@/lib/access";
import type { User } from "@/lib/types";

const admin: User = { id: "u_admin", name: "Entry Admin", email: "admin@entry.demo", role: "admin" };

describe("checkout + check-in", () => {
  it("creates an order and tickets, then checks in", () => {
    const db = getDb();
    const event = db.prepare("SELECT id, organizer_id FROM events LIMIT 1").get() as { id: string; organizer_id: string };
    expect(event).toBeTruthy();
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    expect(order.tickets.length).toBe(1);
    const code = order.tickets[0].code;
    const result = checkInTicket(code, event.id, event.organizer_id);
    expect(result.status).toBe("ok");
    // second check-in is already
    const second = checkInTicket(code, event.id, event.organizer_id);
    expect(second.status).toBe("already");
  });

  it("rejects overselling", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id, quantity FROM tiers WHERE event_id = ? LIMIT 1").get(event.id) as { id: string; quantity: number };
    expect(() => createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: tier.quantity + 1000 }])).toThrow();
  });
});

describe("refunds", () => {
  it("applies a full refund and marks order refunded", () => {
    const db = getDb();
    const event = db.prepare("SELECT id, organizer_id FROM events LIMIT 1").get() as { id: string; organizer_id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const res = applyRefund(order.orderId, order.totalCents, [order.tickets[0].id]);
    expect(res.status).toBe("refunded");
  });
});

describe("webhook idempotency", () => {
  it("returns the same order for the same payment reference", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const ref = "pay_ref_test_1";
    const o1 = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }], { reference: ref });
    const o2 = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }], { reference: ref });
    expect(o2.orderId).toBe(o1.orderId);
  });
});

describe("blocking", () => {
  it("blocks an email and findUserBlock detects it", () => {
    const headers = new Headers();
    const rule = createAccessRule({ kind: "email", value: "blocked@example.com", reason: "test" }, admin, headers);
    expect(rule.kind).toBe("email");
    const found = findUserBlock("someone", "blocked@example.com");
    expect(found).not.toBeNull();
  });
});
