import { describe, it, expect } from "vitest";
import { getDb } from "@/lib/db";
import { createOrder, issueCompTickets } from "@/lib/db";

describe("event capacity race", () => {
  it("prevents overselling when two checkouts race for the last ticket", async () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tierId = `tier_race_${Date.now()}`;
    db.prepare(
      "INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size, comp_sold) VALUES (?, ?, ?, ?, ?, ?, 0, 99, 1, 0)",
    ).run(tierId, event.id, "Race Tier", "last ticket", 1000, 1);

    const results = await Promise.allSettled([
      Promise.resolve().then(() => createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId, quantity: 1 }])),
      Promise.resolve().then(() => createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId, quantity: 1 }])),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const sold = (db.prepare("SELECT sold FROM tiers WHERE id = ?").get(tierId) as { sold: number }).sold;
    expect(sold).toBe(1);
  });

  it("rejects a comp ticket when capacity is exhausted", () => {
    const db = getDb();
    const event = db.prepare("SELECT id, organizer_id FROM events LIMIT 1").get() as { id: string; organizer_id: string };
    const tierId = `tier_comp_${Date.now()}`;
    db.prepare(
      "INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size, comp_sold) VALUES (?, ?, ?, ?, ?, ?, ?, 99, 1, 0)",
    ).run(tierId, event.id, "Comp Tier", "full", 1000, 1, 1);
    expect(() => issueCompTickets(event.organizer_id, event.id, tierId, 1, "Guest")).toThrow();
  });
});