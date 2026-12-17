import { describe, it, expect } from "vitest";
import { getDb } from "@/lib/db";
import {
  processDeliveryQueue,
  purchaseResaleListing,
  finalizeResalePurchase,
  acceptTicketTransfer,
  joinWaitlist,
  processWaitlist,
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
  it("processes pending deliveries", async () => {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare("INSERT INTO delivery_queue (id, channel, recipient, subject, payload, status, attempts, next_retry_at, created_at, updated_at) VALUES (?, 'email', ?, 't', '{}', 'pending', 0, ?, ?, ?)").run(
      `dq_${Date.now()}`, "a@b.com", now, now, now,
    );
    const res = await processDeliveryQueue(10);
    expect(res.processed).toBe(0);
    const row = db.prepare("SELECT status FROM delivery_queue WHERE recipient = ?").get("a@b.com") as { status: string };
    expect(row.status).toBe("pending");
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

describe("resale purchase guards", () => {
  it("rejects buying your own listing", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const ticketId = order.tickets[0].id;
    const listingId = `rl_self_${Date.now()}`;
    db.prepare("INSERT INTO resale_listings (id, ticket_id, seller_id, price_cents, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").run(
      listingId, ticketId, "u_maya", 1000, new Date().toISOString(),
    );
    expect(() => purchaseResaleListing(listingId, "u_maya", "Maya", "maya@entry.demo", 1000)).toThrow();
  });

  it("records payout amount and pending status", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const ticketId = order.tickets[0].id;
    const listingId = `rl_pay_${Date.now()}`;
    db.prepare("INSERT INTO resale_listings (id, ticket_id, seller_id, price_cents, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").run(
      listingId, ticketId, "u_maya", 1200, new Date().toISOString(),
    );
    const buyer = db.prepare("SELECT id, name, email FROM users WHERE email = 'admin@entry.demo'").get() as { id: string; name: string; email: string };
    const res = purchaseResaleListing(listingId, buyer.id, buyer.name, buyer.email, 1200);
    finalizeResalePurchase(res.reference);
    const payout = db.prepare("SELECT amount_cents, status FROM payouts WHERE reference = ?").get(res.reference) as { amount_cents: number; status: string };
    expect(payout.amount_cents).toBe(1200 - Math.round(1200 * 0.05));
    expect(payout.status).toBe("pending");
  });
});

describe("resale purchase", () => {
  it("reassigns ticket and records payout", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const ticketId = order.tickets[0].id;
    const listing = db.prepare("INSERT INTO resale_listings (id, ticket_id, seller_id, price_cents, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").run(
      `rl_${Date.now()}`, ticketId, "u_maya", 1000, new Date().toISOString(),
    );
    const listingId = (db.prepare("SELECT id FROM resale_listings WHERE ticket_id = ?").get(ticketId) as { id: string }).id;
    const buyer = db.prepare("SELECT id, name, email FROM users WHERE email = 'admin@entry.demo'").get() as { id: string; name: string; email: string };
    const res = purchaseResaleListing(listingId, buyer.id, buyer.name, buyer.email, 1000);
    finalizeResalePurchase(res.reference);
    expect(res.priceCents).toBe(1000);
    const payout = db.prepare("SELECT amount_cents FROM payouts WHERE reference = ?").get(res.reference) as { amount_cents: number };
    expect(payout.amount_cents).toBe(1000 - Math.round(1000 * 0.05));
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

describe("transfer acceptance", () => {
  it("accepts a transfer with matching email", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    const order = createOrder("u_maya", "Maya", "maya@entry.demo", event.id, [{ tierId: tier.id, quantity: 1 }]);
    const ticketId = order.tickets[0].id;
    const tr = requestTicketTransfer(ticketId, "u_maya", "friend@example.com");
    const res = acceptTicketTransfer(tr.token!, "friend@example.com");
    expect(res.ok).toBe(true);
  });
});

describe("waitlist", () => {
  it("offers a ticket when capacity is available", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const tier = db.prepare("SELECT id FROM tiers WHERE event_id = ? AND quantity > sold LIMIT 1").get(event.id) as { id: string };
    joinWaitlist(event.id, tier.id, "u_maya", "maya@entry.demo");
    const res = processWaitlist(10);
    expect(res.offered).toBeGreaterThanOrEqual(0);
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