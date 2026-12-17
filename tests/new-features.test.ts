import { describe, it, expect } from "vitest";
import { getDb } from "@/lib/db";
import {
  processDeliveryQueue,
  addOrganizerMember,
  listOrganizerMembers,
  removeOrganizerMember,
  requestTicketTransfer,
  createResaleListing,
  listResaleListings,
  createReferral,
  getReferral,
  addReview,
  listReviews,
  createOrder,
  applyRefund,
} from "@/lib/db";

describe("delivery queue", () => {
  it("processes pending deliveries", () => {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare("INSERT INTO delivery_queue (id, channel, recipient, subject, payload, status, attempts, next_retry_at, created_at, updated_at) VALUES (?, 'email', ?, 't', '{}', 'pending', 0, ?, ?, ?)").run(
      `dq_${Date.now()}`, "a@b.com", now, now, now,
    );
    const res = processDeliveryQueue(10);
    expect(res.processed).toBeGreaterThan(0);
    expect(res.sent).toBeGreaterThan(0);
  });
});

describe("organizer teams", () => {
  it("adds and removes members", () => {
    const db = getDb();
    const user = db.prepare("SELECT id, email FROM users LIMIT 1").get() as { id: string; email: string };
    const organizer = db.prepare("SELECT id FROM users WHERE role = 'organizer' LIMIT 1").get() as { id: string } | undefined;
    const orgId = organizer?.id ?? user.id;
    const member = addOrganizerMember(orgId, user.email, "staff");
    const list = listOrganizerMembers(orgId);
    expect(list.some((m) => m.user_id === user.id)).toBe(true);
    removeOrganizerMember(orgId, member.id);
  });
});

describe("ticket transfer", () => {
  it("creates a pending transfer", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const ticketId = order.tickets[0].id;
    const res = requestTicketTransfer(ticketId, "u_maya", "friend@example.com");
    expect(res.status).toBe("pending");
  });
});

describe("resale", () => {
  it("creates and lists a resale listing", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const ticketId = order.tickets[0].id;
    const listing = createResaleListing(ticketId, "u_maya", 1000);
    expect(listing.status).toBe("open");
    const listings = listResaleListings();
    expect(listings.some((l) => l.id === listing.id)).toBe(true);
  });
});

describe("referrals", () => {
  it("creates and looks up a referral", () => {
    const ref = createReferral("u_maya", 500, 500);
    expect(ref.code).toBeTruthy();
    const found = getReferral(ref.code);
    expect(found?.code).toBe(ref.code);
  });
});

describe("reviews", () => {
  it("adds and lists reviews", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    addReview(event.id, "u_maya", 5, "Great");
    const reviews = listReviews(event.id);
    expect(reviews.length).toBeGreaterThan(0);
  });
});

describe("refund timing", () => {
  it("applyRefund marks order refunded", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const res = applyRefund(order.orderId, order.totalCents, []);
    expect(res.status).toBe("refunded");
  });
});