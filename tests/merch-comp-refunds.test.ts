import { describe, it, expect } from "vitest";
import { getDb } from "@/lib/db";
import { createOrder, applyRefund, issueCompTickets } from "@/lib/db";

describe("merch checkout", () => {
  it("records addons, decrements stock, and includes merch in total", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const merchId = `merch_test_${Date.now()}`;
    db.prepare("INSERT INTO merch_items (id, event_id, name, price_cents, stock, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      merchId, event.id, "Test Shirt", 1500, 5, new Date().toISOString(),
    );
    const beforeStock = (db.prepare("SELECT stock FROM merch_items WHERE id = ?").get(merchId) as { stock: number }).stock;
    expect(beforeStock).toBe(5);

    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }], undefined, {
      addons: [{ merchItemId: merchId, name: "Test Shirt", quantity: 2, unitPriceCents: 1500 }],
      donationCents: 300,
    });
    expect(order.tickets.length).toBe(1);
    // total includes ticket + merch + donation + fee
    expect(order.totalCents).toBeGreaterThan(1500 * 2 + 300);

    const afterStock = (db.prepare("SELECT stock FROM merch_items WHERE id = ?").get(merchId) as { stock: number }).stock;
    expect(afterStock).toBe(3);

    const addons = db.prepare("SELECT kind, quantity, total_cents FROM order_addons WHERE order_id = ?").all(order.orderId) as { kind: string; quantity: number; total_cents: number }[];
    expect(addons.length).toBe(2);
    expect(addons.find((a) => a.kind === "merch")?.quantity).toBe(2);
    expect(addons.find((a) => a.kind === "donation")?.total_cents).toBe(300);
  });

  it("rejects overselling merch stock", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const merchId = `merch_test2_${Date.now()}`;
    db.prepare("INSERT INTO merch_items (id, event_id, name, price_cents, stock, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
      merchId, event.id, "Limited", 1000, 1, new Date().toISOString(),
    );
    expect(() =>
      createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }], undefined, {
        addons: [{ merchItemId: merchId, name: "Limited", quantity: 5, unitPriceCents: 1000 }],
        donationCents: 0,
      }),
    ).toThrow();
  });
});

describe("comp tickets", () => {
  it("issues comp tickets, increments comp_sold, and stores organizer email", () => {
    const db = getDb();
    const event = db.prepare("SELECT id, organizer_id FROM events LIMIT 1").get() as { id: string; organizer_id: string };
    const tier = db.prepare("SELECT id, name FROM tiers WHERE event_id = ? AND quantity > sold + comp_sold LIMIT 1").get(event.id) as { id: string; name: string };
    const beforeComp = (db.prepare("SELECT COALESCE(SUM(comp_sold),0) AS c FROM tiers WHERE event_id = ?").get(event.id) as { c: number }).c;

    const result = issueCompTickets(event.organizer_id, event.id, tier.id, 2, "Guest");
    expect(result.tickets.length).toBe(2);

    const afterComp = (db.prepare("SELECT COALESCE(SUM(comp_sold),0) AS c FROM tiers WHERE event_id = ?").get(event.id) as { c: number }).c;
    expect(afterComp).toBe(beforeComp + 2);

    const order = db.prepare("SELECT buyer_email, payment_status FROM orders WHERE id = (SELECT order_id FROM tickets WHERE id = ?)").get(result.tickets[0].id) as { buyer_email: string; payment_status: string };
    expect(order.payment_status).toBe("comp");
    const organizer = db.prepare("SELECT email FROM users WHERE id = ?").get(event.organizer_id) as { email: string };
    expect(order.buyer_email).toBe(organizer.email);

    const compFlag = db.prepare("SELECT comp FROM tickets WHERE id = ?").get(result.tickets[0].id) as { comp: number };
    expect(compFlag.comp).toBe(1);
  });

  it("enforces the per-event comp limit", () => {
    const db = getDb();
    const event = db.prepare("SELECT id, organizer_id FROM events LIMIT 1").get() as { id: string; organizer_id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold + comp_sold LIMIT 1").get(event.id) as { id: string } | undefined;
    if (!tier) return;
    // Force limit by checking it throws when exceeding 10 total
    const existing = (db.prepare("SELECT COALESCE(SUM(comp_sold),0) AS c FROM tiers WHERE event_id = ?").get(event.id) as { c: number }).c;
    const remaining = 10 - existing;
    if (remaining <= 0) {
      expect(() => issueCompTickets(event.organizer_id, event.id, tier.id, 1, "Guest")).toThrow();
    } else {
      // issue remaining + 1 should throw
      expect(() => issueCompTickets(event.organizer_id, event.id, tier.id, remaining + 1, "Guest")).toThrow();
    }
  });
});

describe("self-serve refunds", () => {
  it("applyRefund marks order refunded", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const res = applyRefund(order.orderId, order.totalCents, []);
    expect(res.status).toBe("refunded");
    const row = db.prepare("SELECT refunded_cents FROM orders WHERE id = ?").get(order.orderId) as { refunded_cents: number };
    expect(row.refunded_cents).toBe(order.totalCents);
  });

  it("refund_requests table accepts a queued request", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const id = `rr_test_${Date.now()}`;
    db.prepare("INSERT INTO refund_requests (id, order_id, user_id, reason, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)").run(
      id, order.orderId, "u_maya", "too late", new Date().toISOString(),
    );
    const row = db.prepare("SELECT status FROM refund_requests WHERE id = ?").get(id) as { status: string };
    expect(row.status).toBe("pending");
  });
});