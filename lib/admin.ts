import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type {
  AdminAccount,
  AdminAccounts,
  AdminCheckin,
  AdminEvent,
  AdminOrder,
  AdminOverview,
  AdminTicket,
  CheckInMethod,
} from "@/lib/types";

/* -------------------------------------------------------------------------- */
/*  Admin reads                                                               */
/* -------------------------------------------------------------------------- */

type AdminEventRow = {
  id: string;
  slug: string;
  title: string;
  category: string;
  cover_url: string;
  accent: string;
  status: string;
  sales_paused: number;
  featured: number;
  starts_at: string;
  ends_at: string;
  timezone: string;
  venue: string;
  city: string;
  state: string;
  organizer_id: string;
  organizer_name: string;
  organizer_email: string;
  capacity: number;
  sold: number;
  gross_cents: number;
  order_count: number;
  checked_in: number;
  created_at: string;
};

function mapAdminEvent(row: AdminEventRow): AdminEvent {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    coverUrl: row.cover_url,
    accent: row.accent,
    status: row.status,
    salesPaused: Boolean(row.sales_paused),
    featured: Boolean(row.featured),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    timezone: row.timezone,
    venue: row.venue,
    city: row.city,
    state: row.state,
    organizerId: row.organizer_id,
    organizerName: row.organizer_name,
    organizerEmail: row.organizer_email,
    capacity: Number(row.capacity) || 0,
    sold: Number(row.sold) || 0,
    grossCents: Number(row.gross_cents) || 0,
    orderCount: Number(row.order_count) || 0,
    checkedIn: Number(row.checked_in) || 0,
    createdAt: row.created_at,
    isPast: new Date(row.ends_at).getTime() < Date.now(),
  };
}

export function getAdminEvents(): AdminEvent[] {
  const rows = getDb().prepare(`
    SELECT e.id, e.slug, e.title, e.category, e.cover_url, e.accent, e.status, e.sales_paused, e.featured,
           e.starts_at, e.ends_at, e.timezone, e.venue, e.city, e.state, e.organizer_id, e.created_at,
           u.name AS organizer_name, u.email AS organizer_email,
                       COALESCE((SELECT SUM(t.quantity * t.bundle_size) FROM tiers t WHERE t.event_id = e.id), 0) AS capacity,
            COALESCE((SELECT SUM(t.sold) FROM tiers t WHERE t.event_id = e.id), 0) AS sold,
           COALESCE((SELECT SUM(t.sold * t.price_cents) FROM tiers t WHERE t.event_id = e.id), 0) AS gross_cents,
           (SELECT COUNT(*) FROM orders o WHERE o.event_id = e.id) AS order_count,
           (SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.checked_in_at IS NOT NULL) AS checked_in
    FROM events e JOIN users u ON u.id = e.organizer_id
    ORDER BY e.created_at DESC, e.starts_at DESC
  `).all() as unknown as AdminEventRow[];
  return rows.map(mapAdminEvent);
}

type OrderJoinRow = {
  id: string;
  reference: string;
  created_at: string;
  buyer_name: string;
  buyer_email: string;
  user_id: string | null;
  status: string;
  subtotal_cents: number;
  fee_cents: number;
  total_cents: number;
  event_id: string;
  event_title: string;
  event_starts_at: string;
  event_timezone: string;
  organizer_name: string;
};

type TicketJoinRow = {
  id: string;
  order_id: string;
  code: string;
  attendee_name: string;
  tier_name: string;
  price_cents: number;
  checked_in_at: string | null;
  checkin_method: string | null;
  checkin_device_name: string | null;
  operator_name: string | null;
};

export function getAdminOrders(options: { limit?: number } = {}): AdminOrder[] {
  const db = getDb();
  const limitSql = options.limit ? `LIMIT ${Math.max(1, Math.floor(options.limit))}` : "";
  const orderRows = db.prepare(`
    SELECT o.id, o.reference, o.created_at, o.buyer_name, o.buyer_email, o.user_id, o.status,
           o.subtotal_cents, o.fee_cents, o.total_cents, o.event_id,
           e.title AS event_title, e.starts_at AS event_starts_at, e.timezone AS event_timezone,
           COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name
    FROM orders o
    JOIN events e ON e.id = o.event_id
    JOIN users u ON u.id = e.organizer_id
    ORDER BY o.created_at DESC, o.rowid DESC
    ${limitSql}
  `).all() as unknown as OrderJoinRow[];

  const ticketStmt = db.prepare(`
    SELECT t.id, t.order_id, t.code, t.attendee_name, tr.name AS tier_name, tr.price_cents,
           t.checked_in_at, t.checkin_method, t.checkin_device_name, op.name AS operator_name
    FROM tickets t
    JOIN tiers tr ON tr.id = t.tier_id
    LEFT JOIN users op ON op.id = t.checked_in_by
    WHERE t.order_id = ?
    ORDER BY t.rowid ASC
  `);

  return orderRows.map((row) => {
    const tickets = (ticketStmt.all(row.id) as unknown as TicketJoinRow[]).map<AdminTicket>((ticket) => ({
      id: ticket.id,
      code: ticket.code,
      attendeeName: ticket.attendee_name,
      tierName: ticket.tier_name,
      priceCents: ticket.price_cents,
      checkedInAt: ticket.checked_in_at,
      checkinMethod: (ticket.checkin_method as CheckInMethod | null) ?? "seed",
      checkinBy:
        ticket.checkin_method === "device"
          ? ticket.checkin_device_name ?? "Scanner device"
          : ticket.checkin_method === "seed"
            ? "Past event import"
            : ticket.operator_name ?? "Organizer",
    }));
    return {
      id: row.id,
      reference: row.reference,
      createdAt: row.created_at,
      buyerName: row.buyer_name,
      buyerEmail: row.buyer_email,
      userId: row.user_id,
      status: row.status,
      subtotalCents: row.subtotal_cents,
      feeCents: row.fee_cents,
      totalCents: row.total_cents,
      eventId: row.event_id,
      eventTitle: row.event_title,
      eventStartsAt: row.event_starts_at,
      eventTimezone: row.event_timezone,
      organizerName: row.organizer_name,
      tickets,
    };
  });
}

export function getAdminOverview(currentIp: string): AdminOverview {
  const db = getDb();
  const now = new Date().toISOString();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();

  const orderTotals = db.prepare(
    "SELECT COALESCE(SUM(subtotal_cents), 0) AS gross, COALESCE(SUM(fee_cents), 0) AS fees, COUNT(*) AS count FROM orders",
  ).get() as unknown as { gross: number; fees: number; count: number };
  const ticketTotals = db.prepare(
    "SELECT COUNT(*) AS count, COALESCE(SUM(CASE WHEN checked_in_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS checked FROM tickets",
  ).get() as unknown as { count: number; checked: number };
  const eventTotals = db.prepare(`
    SELECT COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN status = 'published' AND ends_at > ? THEN 1 ELSE 0 END), 0) AS live,
           COALESCE(SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END), 0) AS drafts
    FROM events
  `).get(now) as unknown as { total: number; live: number; drafts: number };
  const userTotals = db.prepare(
    "SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN role = 'organizer' THEN 1 ELSE 0 END), 0) AS organizers FROM users",
  ).get() as unknown as { total: number; organizers: number };
  const ruleTotal = db.prepare("SELECT COUNT(*) AS count FROM blocks").get() as unknown as { count: number };
  const hitTotals = db.prepare(
    "SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END), 0) AS recent FROM block_hits",
  ).get(dayAgo) as unknown as { total: number; recent: number };

  const events = getAdminEvents();
  const recentOrders = getAdminOrders({ limit: 8 });
  const topEvents = [...events].sort((a, b) => b.grossCents - a.grossCents).slice(0, 5);

  return {
    totals: {
      grossCents: orderTotals.gross,
      feesCents: orderTotals.fees,
      orderCount: orderTotals.count,
      ticketCount: ticketTotals.count,
      checkedInCount: ticketTotals.checked,
      eventCount: eventTotals.total,
      liveEvents: eventTotals.live,
      draftEvents: eventTotals.drafts,
      accountCount: userTotals.total,
      organizerCount: userTotals.organizers,
      ruleCount: ruleTotal.count,
      hitCount: hitTotals.total,
      hitCount24h: hitTotals.recent,
    },
    recentOrders,
    topEvents,
    currentIp,
  };
}

type CheckinRow = {
  ticket_id: string;
  code: string;
  attendee_name: string;
  buyer_email: string;
  tier_name: string;
  order_reference: string;
  checked_in_at: string;
  checkin_method: string | null;
  checkin_device_name: string | null;
  operator_name: string | null;
  device_name: string | null;
  device_location: string | null;
  event_id: string;
  event_title: string;
  event_starts_at: string;
  event_timezone: string;
  organizer_name: string;
};

export function getAdminCheckins(): AdminCheckin[] {
  const rows = getDb().prepare(`
    SELECT t.id AS ticket_id, t.code, t.attendee_name, o.buyer_email, tr.name AS tier_name,
           o.reference AS order_reference, t.checked_in_at, t.checkin_method, t.checkin_device_name,
           op.name AS operator_name, d.name AS device_name, d.location AS device_location,
           e.id AS event_id, e.title AS event_title, e.starts_at AS event_starts_at,
           e.timezone AS event_timezone, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name
    FROM tickets t
    JOIN orders o ON o.id = t.order_id
    JOIN tiers tr ON tr.id = t.tier_id
    JOIN events e ON e.id = t.event_id
    JOIN users u ON u.id = e.organizer_id
    LEFT JOIN users op ON op.id = t.checked_in_by
    LEFT JOIN scanner_devices d ON d.id = t.checkin_device_id
    WHERE t.checked_in_at IS NOT NULL
    ORDER BY t.checked_in_at DESC, t.rowid DESC
  `).all() as unknown as CheckinRow[];

  return rows.map((row) => {
    const stored = row.checkin_method as CheckInMethod | null;
    const method: CheckInMethod = stored && ["list", "manual", "camera", "device", "seed"].includes(stored) ? stored : "seed";
    let operatorName = row.operator_name ?? "Organizer";
    let deviceLocation = "";
    if (method === "device") {
      operatorName = row.checkin_device_name ?? row.device_name ?? "Scanner device";
      deviceLocation = row.device_location ?? "";
    } else if (method === "seed") {
      operatorName = "Entry import";
    }
    return {
      ticketId: row.ticket_id,
      code: row.code,
      attendeeName: row.attendee_name,
      buyerEmail: row.buyer_email,
      tierName: row.tier_name,
      orderReference: row.order_reference,
      checkedInAt: row.checked_in_at,
      method,
      operatorName,
      deviceLocation,
      eventId: row.event_id,
      eventTitle: row.event_title,
      eventStartsAt: row.event_starts_at,
      eventTimezone: row.event_timezone,
      organizerName: row.organizer_name,
    };
  });
}

type AccountRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
  org_name: string;
  contact_email: string;
  contact_phone: string;
  website: string;
  bio: string;
  event_count: number;
  ticket_count: number;
  gross_cents: number;
  checked_in: number;
  order_count: number;
  spent_cents: number;
  block_id: string | null;
  block_reason: string | null;
};

export function getAdminAccounts(): AdminAccounts {
  const rows = getDb().prepare(`
    SELECT u.id, u.name, u.email, u.role, u.created_at, u.org_name, u.contact_email, u.contact_phone,
           u.website, u.bio,
           (SELECT COUNT(*) FROM events e WHERE e.organizer_id = u.id) AS event_count,
           COALESCE((SELECT SUM(tr.sold) FROM tiers tr JOIN events e ON e.id = tr.event_id WHERE e.organizer_id = u.id), 0) AS ticket_count,
           COALESCE((SELECT SUM(tr.sold * tr.price_cents) FROM tiers tr JOIN events e ON e.id = tr.event_id WHERE e.organizer_id = u.id), 0) AS gross_cents,
           (SELECT COUNT(*) FROM tickets t JOIN events e ON e.id = t.event_id WHERE e.organizer_id = u.id AND t.checked_in_at IS NOT NULL) AS checked_in,
           (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count,
           COALESCE((SELECT SUM(o.total_cents) FROM orders o WHERE o.user_id = u.id), 0) AS spent_cents,
           (SELECT b.id FROM blocks b WHERE (b.kind = 'user' AND b.value = u.id) OR (b.kind = 'email' AND lower(b.value) = lower(u.email)) LIMIT 1) AS block_id,
           (SELECT b.reason FROM blocks b WHERE (b.kind = 'user' AND b.value = u.id) OR (b.kind = 'email' AND lower(b.value) = lower(u.email)) LIMIT 1) AS block_reason
    FROM users u
    ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'organizer' THEN 1 ELSE 2 END, u.created_at ASC
  `).all() as unknown as AccountRow[];

  const accounts: AdminAccount[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as AdminAccount["role"],
    createdAt: row.created_at,
    orgName: row.org_name,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone,
    website: row.website,
    bio: row.bio,
    eventCount: Number(row.event_count) || 0,
    ticketCount: Number(row.ticket_count) || 0,
    grossCents: Number(row.gross_cents) || 0,
    checkedIn: Number(row.checked_in) || 0,
    orderCount: Number(row.order_count) || 0,
    spentCents: Number(row.spent_cents) || 0,
    blockId: row.block_id,
    blockReason: row.block_reason,
  }));

  return { accounts, adminCount: accounts.filter((account) => account.role === "admin").length };
}

/* -------------------------------------------------------------------------- */
/*  Admin mutations                                                           */
/* -------------------------------------------------------------------------- */

export function adminSetEventStatus(eventId: string, status: "draft" | "published"): AdminEvent {
  const db = getDb();
  const row = db.prepare("SELECT id FROM events WHERE id = ?").get(eventId);
  if (!row) throw new AppError("Event not found.", 404);
  if (status === "published") {
    const count = db.prepare("SELECT COUNT(*) AS count FROM tiers WHERE event_id = ?").get(eventId) as unknown as { count: number };
    if (count.count < 1) throw new AppError("Add at least one ticket type before publishing.", 409);
  }
  db.prepare("UPDATE events SET status = ? WHERE id = ?").run(status, eventId);
  const event = getAdminEvents().find((item) => item.id === eventId);
  if (!event) throw new AppError("Event not found.", 404);
  return event;
}

export function adminSetEventPaused(eventId: string, paused: boolean): AdminEvent {
  const db = getDb();
  const row = db.prepare("SELECT id FROM events WHERE id = ?").get(eventId);
  if (!row) throw new AppError("Event not found.", 404);
  db.prepare("UPDATE events SET sales_paused = ? WHERE id = ?").run(paused ? 1 : 0, eventId);
  const event = getAdminEvents().find((item) => item.id === eventId);
  if (!event) throw new AppError("Event not found.", 404);
  return event;
}

export function adminDeleteEvent(eventId: string): { title: string; ordersRemoved: number; ticketsRemoved: number } {
  const db = getDb();
  const event = db.prepare("SELECT id, title FROM events WHERE id = ?").get(eventId) as unknown as
    | { id: string; title: string }
    | undefined;
  if (!event) throw new AppError("Event not found.", 404);

  db.exec("BEGIN IMMEDIATE");
  try {
    const tickets = db.prepare("SELECT COUNT(*) AS count FROM tickets WHERE event_id = ?").get(eventId) as unknown as { count: number };
    const orders = db.prepare("SELECT COUNT(*) AS count FROM orders WHERE event_id = ?").get(eventId) as unknown as { count: number };
    db.prepare("DELETE FROM tickets WHERE event_id = ?").run(eventId);
    db.prepare("DELETE FROM orders WHERE event_id = ?").run(eventId);
    db.prepare("DELETE FROM scanner_devices WHERE event_id = ?").run(eventId);
    db.prepare("DELETE FROM tiers WHERE event_id = ?").run(eventId);
    db.prepare("DELETE FROM events WHERE id = ?").run(eventId);
    db.exec("COMMIT");
    return { title: event.title, ordersRemoved: orders.count, ticketsRemoved: tickets.count };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function adminUpdateAccountRole(targetId: string, role: unknown, actorId: string): AdminAccount {
  const db = getDb();
  if (role !== "user" && role !== "organizer" && role !== "admin") throw new AppError("Choose a valid role.", 400);
  const target = db.prepare("SELECT id, role, name FROM users WHERE id = ?").get(targetId) as unknown as
    | { id: string; role: string; name: string }
    | undefined;
  if (!target) throw new AppError("Account not found.", 404);
  if (target.id === actorId) throw new AppError("You cannot change your own role.", 400);
  if (target.role === role) {
    const current = getAdminAccounts().accounts.find((account) => account.id === targetId);
    if (current) return current;
  }
  if (target.role === "admin" && role !== "admin") {
    const admins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get() as unknown as { count: number };
    if (admins.count <= 1) throw new AppError("You cannot remove the last admin account.", 400);
  }
  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, targetId);
  const updated = getAdminAccounts().accounts.find((account) => account.id === targetId);
  if (!updated) throw new AppError("Account not found.", 404);
  return updated;
}

export function adminDeleteAccount(targetId: string, actorId: string): { name: string; eventsRemoved: number; ordersRemoved: number } {
  const db = getDb();
  const target = db.prepare("SELECT id, name, role FROM users WHERE id = ?").get(targetId) as unknown as
    | { id: string; name: string; role: string }
    | undefined;
  if (!target) throw new AppError("Account not found.", 404);
  if (target.id === actorId) throw new AppError("You cannot delete your own account.", 400);
  if (target.role === "admin") throw new AppError("Admin accounts cannot be deleted.", 400);

  db.exec("BEGIN IMMEDIATE");
  try {
    const owned = db.prepare("SELECT id FROM events WHERE organizer_id = ?").all(targetId) as unknown as { id: string }[];
    let ordersRemoved = 0;
    for (const event of owned) {
      const orders = db.prepare("SELECT COUNT(*) AS count FROM orders WHERE event_id = ?").get(event.id) as unknown as { count: number };
      ordersRemoved += orders.count;
      db.prepare("DELETE FROM tickets WHERE event_id = ?").run(event.id);
      db.prepare("DELETE FROM orders WHERE event_id = ?").run(event.id);
      db.prepare("DELETE FROM scanner_devices WHERE event_id = ?").run(event.id);
      db.prepare("DELETE FROM tiers WHERE event_id = ?").run(event.id);
      db.prepare("DELETE FROM events WHERE id = ?").run(event.id);
    }
    db.prepare("DELETE FROM blocks WHERE kind = 'user' AND value = ?").run(targetId);
    db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
    db.exec("COMMIT");
    return { name: target.name, eventsRemoved: owned.length, ordersRemoved };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
