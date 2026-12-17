import { describe, it, expect } from "vitest";
import { getDb } from "@/lib/db";
import { createOrder, applyRefund } from "@/lib/db";
import { getEventDetailById } from "@/lib/db";

describe("bundle tiers", () => {
  it("generates bundleSize admissions per unit purchased", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tierId = `tier_bundle_${Date.now()}`;
    db.prepare(
      "INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size) VALUES (?, ?, ?, ?, ?, ?, 0, 99, ?)",
    ).run(tierId, event.id, "Bundle", "Bundle of 3", 3000, 2, 3);
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId, quantity: 2 }]);
    expect(order.tickets.length).toBe(6);
    const detail = getEventDetailById(event.id)!;
    const tier = detail.tiers.find((t) => t.id === tierId)!;
    expect(tier.sold).toBe(6);
    expect(detail.sold).toBeGreaterThanOrEqual(6);
  });

  it("tracks capacity in admissions", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tierId = `tier_cap_${Date.now()}`;
    db.prepare(
      "INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size) VALUES (?, ?, ?, ?, ?, ?, 0, 99, ?)",
    ).run(tierId, event.id, "CapBundle", "Bundle of 4", 4000, 1, 4);
    const detail = getEventDetailById(event.id)!;
    const tier = detail.tiers.find((t) => t.id === tierId)!;
    // 1 bundle unit * 4 admissions
    expect(tier.remaining).toBe(1);
    expect(detail.capacity).toBeGreaterThanOrEqual(4);
  });

  it("refunds decrement sold by admission count", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tierId = `tier_ref_${Date.now()}`;
    db.prepare(
      "INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size) VALUES (?, ?, ?, ?, ?, ?, 0, 99, ?)",
    ).run(tierId, event.id, "RefBundle", "Bundle of 2", 2000, 5, 2);
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId, quantity: 1 }]);
    expect(order.tickets.length).toBe(2);
    const before = (db.prepare("SELECT sold FROM tiers WHERE id = ?").get(tierId) as { sold: number }).sold;
    expect(before).toBe(2);
    applyRefund(order.orderId, order.totalCents, [order.tickets[0].id]);
    const after = (db.prepare("SELECT sold FROM tiers WHERE id = ?").get(tierId) as { sold: number }).sold;
    expect(after).toBe(1);
  });
});
