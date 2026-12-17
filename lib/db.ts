import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { AppError } from "@/lib/errors";
import { feeFor, MAX_TICKETS_PER_ORDER, slugify } from "@/lib/format";
import { hashPassword, newId, newOrderReference, newScannerToken, newTicketCode } from "@/lib/security";
import type {
  Attendee,
  CheckInResult,
  CheckoutItem,
  EventDetail,
  EventInput,
  EventSummary,
  OrderConfirmation,
  OrganizerEvent,
  TicketTier,
  User,
  WalletOrder,
  WalletTicket,
} from "@/lib/types";

type EventRow = {
  id: string;
  slug: string;
  organizer_id: string;
  title: string;
  category: string;
  tagline: string;
  description: string;
  starts_at: string;
  ends_at: string;
  doors_at: string | null;
  timezone: string;
  venue: string;
  address: string;
  city: string;
  state: string;
  cover_url: string;
  accent: string;
  status: string;
  featured: number;
  sales_paused: number;
  series_id: string | null;
  lineup: string | null;
  created_at: string;
  organizer_name?: string;
  organizer_bio?: string;
};

type TierRow = {
  id: string;
  event_id: string;
  name: string;
  description: string;
  price_cents: number;
  quantity: number;
  sold: number;
  comp_sold: number;
  sort_order: number;
  bundle_size: number;
  early_bird_price_cents: number | null;
  early_bird_until: string | null;
  dynamic_pricing: number;
};

type OrderRow = {
  id: string;
  user_id: string | null;
  event_id: string;
  reference: string;
  subtotal_cents: number;
  fee_cents: number;
  total_cents: number;
  status: string;
  buyer_name: string;
  buyer_email: string;
  created_at: string;
};

type TicketRow = {
  id: string;
  order_id: string;
  event_id: string;
  tier_id: string;
  code: string;
  attendee_name: string;
  checked_in_at: string | null;
  created_at: string;
  tier_name?: string;
  price_cents?: number;
};

type AttendeeRow = {
  id: string;
  name: string;
  email: string;
  tier_name: string;
  price_cents: number;
  code: string;
  order_reference: string;
  checked_in_at: string | null;
  event_title?: string;
};

export type UserWithHash = User & { passwordHash: string; bio: string };

const globalStore = globalThis as unknown as { __entryDb?: DatabaseSync };

function getDb(): DatabaseSync {
  if (!globalStore.__entryDb) {
    const file = process.env.ENTRY_DB_PATH || path.join(process.cwd(), "data", "entry.db");
    mkdirSync(path.dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec("PRAGMA journal_mode = WAL;");
    initSchema(db);
    seedIfEmpty(db);
    ensureAdmin(db);
    globalStore.__entryDb = db;
  }
  return globalStore.__entryDb;
}

export { getDb };

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[];
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function ensureAdmin(db: DatabaseSync) {
  const existing = db.prepare("SELECT id FROM users WHERE email = 'admin@entry.demo' COLLATE NOCASE").get() as unknown as
    | { id: string }
    | undefined;
  if (!existing) {
    db.prepare(
      "INSERT INTO users (id, name, email, password_hash, bio, role, created_at) VALUES (?, ?, ?, ?, '', 'admin', ?)",
    ).run("u_admin", "Entry Admin", "admin@entry.demo", hashPassword("admin123"), new Date().toISOString());
  } else {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ? AND role <> 'admin'").run(existing.id);
  }
  // Everyone who hosts an event gets organizer tools.
  db.prepare(
    "UPDATE users SET role = 'organizer' WHERE role = 'user' AND id IN (SELECT DISTINCT organizer_id FROM events)",
  ).run();
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'user',
      org_name TEXT NOT NULL DEFAULT '',
      contact_email TEXT NOT NULL DEFAULT '',
      contact_phone TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      organizer_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      doors_at TEXT,
      timezone TEXT NOT NULL DEFAULT 'America/New_York',
      venue TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      cover_url TEXT NOT NULL,
      accent TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      featured INTEGER NOT NULL DEFAULT 0,
      sales_paused INTEGER NOT NULL DEFAULT 0,
      series_id TEXT REFERENCES event_series(id),
      lineup TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tiers (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      price_cents INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      sold INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      event_id TEXT NOT NULL REFERENCES events(id),
      reference TEXT NOT NULL UNIQUE,
      subtotal_cents INTEGER NOT NULL,
      fee_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'paid',
      buyer_name TEXT NOT NULL,
      buyer_email TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL REFERENCES events(id),
      tier_id TEXT NOT NULL REFERENCES tiers(id),
      code TEXT NOT NULL UNIQUE,
      attendee_name TEXT NOT NULL,
      checked_in_at TEXT,
      checked_in_by TEXT,
      checkin_method TEXT,
      checkin_device_id TEXT,
      checkin_device_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scanner_devices (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      organizer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      location TEXT NOT NULL DEFAULT '',
      token TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      last_seen_at TEXT,
      last_checkin_at TEXT,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS blocks (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS block_hits (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      path TEXT NOT NULL,
      method TEXT NOT NULL,
      ip TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tiers_event ON tiers(event_id);
    CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_orders_event ON orders(event_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_event ON tickets(event_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_order ON tickets(order_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_devices_event ON scanner_devices(event_id);
    CREATE INDEX IF NOT EXISTS idx_devices_token ON scanner_devices(token);
    CREATE INDEX IF NOT EXISTS idx_blocks_kind ON blocks(kind, value);
    CREATE INDEX IF NOT EXISTS idx_block_hits_created ON block_hits(created_at);
  `);

  // Bring databases from earlier versions up to the current schema.
  ensureColumn(db, "users", "role", "TEXT NOT NULL DEFAULT 'user'");
  ensureColumn(db, "users", "org_name", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "contact_email", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "contact_phone", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "website", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "paystack_subaccount_code", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "kyc_status", "TEXT NOT NULL DEFAULT 'pending'");
  ensureColumn(db, "events", "sales_paused", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "events", "series_id", "TEXT");
  ensureColumn(db, "tickets", "checked_in_by", "TEXT");
  ensureColumn(db, "tickets", "checkin_method", "TEXT");
  ensureColumn(db, "tickets", "checkin_device_id", "TEXT");
  ensureColumn(db, "tickets", "checkin_device_name", "TEXT");
  ensureColumn(db, "orders", "payment_status", "TEXT NOT NULL DEFAULT 'paid'");
  ensureColumn(db, "orders", "paystack_reference", "TEXT");
  ensureColumn(db, "orders", "payment_provider", "TEXT NOT NULL DEFAULT 'demo'");
  ensureColumn(db, "orders", "refunded_cents", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "refunded_at", "TEXT");
  ensureColumn(db, "orders", "resale_listing_id", "TEXT");
  ensureColumn(db, "events", "resale_cap_percent", "INTEGER NOT NULL DEFAULT 110");
  ensureColumn(db, "events", "currency", "TEXT NOT NULL DEFAULT 'KES'");
  ensureColumn(db, "events", "vat_rate", "REAL NOT NULL DEFAULT 0.16");
  ensureColumn(db, "tiers", "dynamic_pricing", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "currency", "TEXT NOT NULL DEFAULT 'KES'");
  ensureColumn(db, "orders", "vat_cents", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "tickets", "status", "TEXT NOT NULL DEFAULT 'active'");
  ensureColumn(db, "tickets", "refunded_at", "TEXT");
  ensureColumn(db, "tiers", "bundle_size", "INTEGER NOT NULL DEFAULT 1");
  ensureColumn(db, "tiers", "comp_sold", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "tickets", "comp", "INTEGER NOT NULL DEFAULT 0");
  db.prepare("UPDATE orders SET payment_status = 'paid' WHERE payment_status IS NULL OR payment_status = ''").run();
  db.prepare("UPDATE tickets SET status = 'active' WHERE status IS NULL OR status = ''").run();

  db.exec(`
    CREATE TABLE IF NOT EXISTS promo_codes (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      discount_type TEXT NOT NULL,
      discount_value INTEGER NOT NULL,
      max_uses INTEGER,
      uses INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      event_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS waitlist (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS saved_events (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY (user_id, event_id)
    );
  `);
  ensureColumn(db, "users", "phone", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "users", "phone_verified", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "users", "email_verified", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "promo_code", "TEXT");
  ensureColumn(db, "orders", "discount_cents", "INTEGER NOT NULL DEFAULT 0");

  db.exec(`
    CREATE TABLE IF NOT EXISTS otp_codes (
      id TEXT PRIMARY KEY,
      identifier TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_otp_identifier ON otp_codes(identifier, purpose, created_at);
    CREATE TABLE IF NOT EXISTS passkeys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      credential_id TEXT NOT NULL UNIQUE,
      public_key TEXT NOT NULL,
      counter INTEGER NOT NULL DEFAULT 0,
      transports TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id);
    CREATE TABLE IF NOT EXISTS webauthn_challenges (
      token TEXT PRIMARY KEY,
      user_id TEXT,
      challenge TEXT NOT NULL,
      kind TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS webhook_events (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      reference TEXT NOT NULL,
      processed_at TEXT NOT NULL,
      UNIQUE(provider, reference, event_type)
    );
    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT NOT NULL,
      ts INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_rate_limits_key ON rate_limits(key, ts);
    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      actor_id TEXT,
      actor_name TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
    CREATE TABLE IF NOT EXISTS delivery_log (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      error TEXT NOT NULL DEFAULT '',
      attempts INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_delivery_status ON delivery_log(status, created_at);
    CREATE TABLE IF NOT EXISTS fraud_flags (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      email TEXT NOT NULL DEFAULT '',
      ip TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_fraud_created ON fraud_flags(created_at);
    CREATE TABLE IF NOT EXISTS merch_items (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      price_cents INTEGER NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS order_addons (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      merch_item_id TEXT,
      name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS refund_requests (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id),
      user_id TEXT,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS event_series (
      id TEXT PRIMARY KEY,
      organizer_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      rrule TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS delivery_queue (
      id TEXT PRIMARY KEY,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT '',
      payload TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      next_retry_at TEXT NOT NULL,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_delivery_queue_status ON delivery_queue(status, next_retry_at);
    CREATE TABLE IF NOT EXISTS organizer_members (
      id TEXT PRIMARY KEY,
      organizer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'staff',
      created_at TEXT NOT NULL,
      UNIQUE(organizer_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS ticket_transfers (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      from_user_id TEXT,
      to_email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS resale_listings (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      seller_id TEXT NOT NULL REFERENCES users(id),
      price_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      owner_user_id TEXT NOT NULL REFERENCES users(id),
      discount_cents INTEGER NOT NULL DEFAULT 0,
      commission_cents INTEGER NOT NULL DEFAULT 0,
      uses INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      UNIQUE(event_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS backup_log (
      id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      path TEXT NOT NULL DEFAULT '',
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      seller_id TEXT NOT NULL REFERENCES users(id),
      amount_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reference TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ticket_transfers (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES tickets(id),
      from_user_id TEXT NOT NULL REFERENCES users(id),
      to_email TEXT NOT NULL,
      token TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      accepted_at TEXT
    );
    CREATE TABLE IF NOT EXISTS waitlist (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id),
      tier_id TEXT NOT NULL REFERENCES tiers(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting',
      created_at TEXT NOT NULL
    );
  `);
  ensureColumn(db, "orders", "currency", "TEXT NOT NULL DEFAULT 'KES'");
  ensureColumn(db, "orders", "tax_cents", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "events", "currency", "TEXT NOT NULL DEFAULT 'KES'");
  ensureColumn(db, "events", "tax_rate", "REAL NOT NULL DEFAULT 0");
  ensureColumn(db, "events", "early_bird_price_cents", "INTEGER");
  ensureColumn(db, "events", "early_bird_until", "TEXT");
  ensureColumn(db, "tiers", "early_bird_price_cents", "INTEGER");
  ensureColumn(db, "tiers", "early_bird_until", "TEXT");
  ensureColumn(db, "orders", "risk_score", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "orders", "chargeback_status", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "tickets", "resale_status", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "ticket_transfers", "token", "TEXT");
  ensureColumn(db, "ticket_transfers", "accepted_at", "TEXT");
  ensureColumn(db, "waitlist", "tier_id", "TEXT");
  ensureColumn(db, "waitlist", "user_id", "TEXT");
  ensureColumn(db, "waitlist", "status", "TEXT NOT NULL DEFAULT 'waiting'");
}

/* -------------------------------------------------------------------------- */
/*  Seed data                                                                 */
/* -------------------------------------------------------------------------- */

function hoursFromNow(days: number, hour: number, minute = 0): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, hour + 5, minute),
  ).toISOString();
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

type SeedTier = {
  name: string;
  description: string;
  priceCents: number;
  quantity: number;
  target: number;
};

type SeedEvent = {
  id: string;
  slug: string;
  organizerId: string;
  title: string;
  category: string;
  tagline: string;
  description: string;
  startsAt: string;
  endsAt: string;
  doorsAt: string | null;
  venue: string;
  address: string;
  city: string;
  state: string;
  coverUrl: string;
  accent: string;
  status: "published" | "draft";
  featured: boolean;
  lineup: string[];
  tiers: SeedTier[];
  demoTickets?: { tierIndex: number; quantity: number }[];
  past?: boolean;
};

const FIRST_NAMES = [
  "Alicia", "Marcus", "Priya", "Jonah", "Elena", "Theo", "Nadia", "Caleb", "Imani", "Sofia",
  "Darius", "Mei", "Oliver", "Rosa", "Kofi", "Hannah", "Julian", "Simone", "Levi", "Amara",
  "Felix", "Noor", "Grayson", "Talia", "Emeka", "Clara", "Rafael", "Yuki", "Maren", "Desmond",
];
const LAST_NAMES = [
  "Bennett", "Okafor", "Shah", "Lindqvist", "Reyes", "Martin", "Hassan", "Wright", "Cole", "Marino",
  "Brooks", "Chen", "Nguyen", "Delgado", "Mensah", "Fischer", "Ortiz", "Laurent", "Abrams", "Nwosu",
  "Hart", "Rahman", "Pike", "Gold", "Adeyemi", "Voss", "Silva", "Tanaka", "Holm", "Price",
];

function seedIfEmpty(db: DatabaseSync) {
  const count = db.prepare("SELECT COUNT(*) AS count FROM events").get() as unknown as { count: number };
  if (count.count > 0) return;

  const nowIso = new Date().toISOString();
  const demoHash = hashPassword("entry123");
  const demoUser = db.prepare(
    "INSERT INTO users (id, name, email, password_hash, bio, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  );

  const users: [string, string, string, string, string][] = [
    ["u_maya", "Maya Okafor", "maya@entry.demo", demoHash, "Independent curator and host of Sunday Service, The Gilded Room, and other good reasons to leave the house."],
    ["u_northlight", "Northlight", "hello@northlight.example", demoHash, "A Brooklyn collective behind long nights in unlikely rooms."],
    ["u_common", "Common Table", "hello@commontable.example", demoHash, "Suppers, conversations, and the occasional perfect tomato."],
    ["u_fieldwork", "Fieldwork", "hello@fieldwork.example", demoHash, "A small team making a big annual day for people who make things."],
    ["u_kitchen", "Kitchen Sink Cinema", "hello@kitchensink.example", demoHash, "Film lovers with a projector, a supper club, and strong opinions."],
    ["u_morning", "Morning Club", "hello@morningclub.example", demoHash, "Runs, swims, and breakfasts before the city gets loud."],
  ];
  for (const [id, name, email, hash, bio] of users) {
    demoUser.run(id, name, email, hash, bio, nowIso);
  }

  const organizerDetails: Record<string, { orgName: string; contactEmail: string; phone: string; website: string }> = {
    u_maya: {
      orgName: "Maya Okafor Presents",
      contactEmail: "hello@mayaokafor.example",
      phone: "+1 212 555 0142",
      website: "https://mayaokafor.example",
    },
    u_northlight: { orgName: "Northlight", contactEmail: "hello@northlight.example", phone: "", website: "" },
    u_common: { orgName: "Common Table", contactEmail: "hello@commontable.example", phone: "", website: "" },
    u_fieldwork: { orgName: "Fieldwork", contactEmail: "hello@fieldwork.example", phone: "", website: "" },
    u_kitchen: { orgName: "Kitchen Sink Cinema", contactEmail: "hello@kitchensink.example", phone: "", website: "" },
    u_morning: { orgName: "Morning Club", contactEmail: "hello@morningclub.example", phone: "", website: "" },
  };
  const setOrganizer = db.prepare(
    "UPDATE users SET role = 'organizer', org_name = ?, contact_email = ?, contact_phone = ?, website = ? WHERE id = ?",
  );
  for (const [id, details] of Object.entries(organizerDetails)) {
    setOrganizer.run(details.orgName, details.contactEmail, details.phone, details.website, id);
  }

  const events: SeedEvent[] = [
    {
      id: "evt_afterglow",
      slug: "afterglow",
      organizerId: "u_northlight",
      title: "Afterglow",
      category: "Music",
      tagline: "A winter warehouse session with three rooms of music and one very late sunrise.",
      description:
        "Afterglow is the party we wish existed in January: a former foundry, three rooms, and a lineup that moves from slow-burning soul to hard-edged house.\n\nSable opens the main room with a live set at 9, then hands over to Mira Sol for the long stretch. Downstairs, Peach Static keeps things loose and low while DJ Nocturne holds the courtyard until the last train.\n\nCome early, stay late. There is a cloakroom, a proper bar, and enough room to dance without apologising.",
      startsAt: hoursFromNow(18, 20, 0),
      endsAt: hoursFromNow(19, 3, 0),
      doorsAt: hoursFromNow(18, 19, 30),
      venue: "The Foundry",
      address: "72 Wythe Ave",
      city: "Brooklyn",
      state: "NY",
      coverUrl: "/images/afterglow.jpg",
      accent: "#FF5A1F",
      status: "published",
      featured: true,
      lineup: ["Sable — live", "Mira Sol", "Peach Static", "DJ Nocturne", "Three rooms, one courtyard"],
      tiers: [
        { name: "Early Bird", description: "Gone in a flash. General admission, first release.", priceCents: 3800, quantity: 150, target: 150 },
        { name: "General Admission", description: "All three rooms, all night long.", priceCents: 5200, quantity: 500, target: 371 },
        { name: "Backstage Pass", description: "GA plus backstage access, a signed poster, and a 1 AM bowl of noodles.", priceCents: 11000, quantity: 60, target: 44 },
      ],
      demoTickets: [{ tierIndex: 1, quantity: 1 }],
    },
    {
      id: "evt_sunday",
      slug: "sunday-service",
      organizerId: "u_maya",
      title: "Sunday Service",
      category: "Music",
      tagline: "Slow records, strong coffee, and nowhere to be until noon.",
      description:
        "Sunday Service is a standing invitation to do less. We take over Halcyon Records, turn the listening room up, and play records that deserve your full attention — gospel, dub, soft rock, and whatever Leila June pulled from the dollar bin that week.\n\nThe coffee is from Fern, the pastries are warm, and the big table is for sharing. Come alone, come with friends, come in whatever you slept in.\n\nDoors at 11. Records off at 3. No laptops, no rush.",
      startsAt: hoursFromNow(6, 11, 0),
      endsAt: hoursFromNow(6, 15, 0),
      doorsAt: hoursFromNow(6, 10, 45),
      venue: "Halcyon Records",
      address: "128 Jefferson St",
      city: "Brooklyn",
      state: "NY",
      coverUrl: "/images/sunday-service.jpg",
      accent: "#8A9A3B",
      status: "published",
      featured: false,
      lineup: ["All-vinyl sets from Leila June", "Listening room open all day", "Pour-over bar by Fern", "Pastries from Burrow"],
      tiers: [
        { name: "Day Pass", description: "Entry for one, all day. Coffee is on us before noon.", priceCents: 2200, quantity: 120, target: 84 },
        { name: "Table for Four", description: "Reserve the big window table for four people. Includes a round of coffee.", priceCents: 7600, quantity: 15, target: 10 },
      ],
    },
    {
      id: "evt_deep-rest",
      slug: "deep-rest",
      organizerId: "u_maya",
      title: "Deep Rest",
      category: "Wellness",
      tagline: "A guided sound bath and long exhale for the end of the year.",
      description:
        "Deep Rest is ninety minutes for your nervous system. We start with simple breathwork, then settle in for a lying-down sound bath with singing bowls, tuning forks, and Oisín Vale's low, steady voice.\n\nNo experience needed. Mats, blankets, and bolsters are provided — just bring warm socks and a willingness to do absolutely nothing.\n\nThe room holds 24 people, which is exactly the point.",
      startsAt: hoursFromNow(9, 19, 0),
      endsAt: hoursFromNow(9, 20, 45),
      doorsAt: hoursFromNow(9, 18, 40),
      venue: "The Still Room",
      address: "45 Walker St",
      city: "Manhattan",
      state: "NY",
      coverUrl: "/images/deep-rest.jpg",
      accent: "#8B7BC7",
      status: "published",
      featured: false,
      lineup: ["Sound bath by Oisín Vale", "Guided breathwork", "Mats and blankets provided", "Herbal tea after"],
      tiers: [
        { name: "Reset", description: "One mat, one blanket, 90 minutes of quiet.", priceCents: 4800, quantity: 24, target: 24 },
      ],
    },
    {
      id: "evt_gilded",
      slug: "gilded-room",
      organizerId: "u_maya",
      title: "The Gilded Room",
      category: "Arts & Culture",
      tagline: "A late-night opening for old masters, new eyes, live cello, and a very good glass of something.",
      description:
        "Step past the velvet rope and into a different century. The Gilded Room pairs rarely shown Northern Renaissance panels with a live cello response from Ada Mbeki, played in the round at 7:30 and 9.\n\nCurator walks run at 7 and 8:30, or you can wander with a glass in hand. The exhibition stays open until 10, and the wine bar — poured by our friends at Grain & Glass — stays open a little longer.\n\nYour ticket includes the full exhibition, both cello sets, and a self-guided audio essay by critic Lena Hart.",
      startsAt: hoursFromNow(12, 18, 30),
      endsAt: hoursFromNow(12, 22, 0),
      doorsAt: hoursFromNow(12, 18, 15),
      venue: "The Flemish Rooms",
      address: "526 W 26th St",
      city: "Manhattan",
      state: "NY",
      coverUrl: "/images/gilded-room.jpg",
      accent: "#D9A441",
      status: "published",
      featured: false,
      lineup: ["Live cello by Ada Mbeki at 7:30 and 9", "Curator walkthroughs at 7 and 8:30", "Natural wine bar by Grain & Glass", "Audio essay by Lena Hart"],
      tiers: [
        { name: "General Admission", description: "Full exhibition, both cello sets, and the audio essay.", priceCents: 1800, quantity: 180, target: 112 },
        { name: "Preview + Print", description: "Everything in GA, plus early entry at 6, a signed exhibition print, and a glass of wine.", priceCents: 4200, quantity: 50, target: 31 },
      ],
    },
    {
      id: "evt_first-light",
      slug: "first-light-5k",
      organizerId: "u_morning",
      title: "First Light 5K",
      category: "Wellness",
      tagline: "A slow, social 5K along the water, with brunch waiting at the finish.",
      description:
        "This is not a race for your personal best. First Light is a 5K for people who like the idea of running more than the running itself. We meet at Pier 45 as the sky turns pink, warm up together, and set off in loose pace groups — from “I mostly walk” to “I do this on purpose.”\n\nEvery finisher gets a medal that doubles as a bottle opener, and the Run + Brunch ticket adds a proper sit-down breakfast at the finish line.\n\nBag drop opens at 6:30. Bring layers. We will handle the rest.",
      startsAt: hoursFromNow(15, 7, 0),
      endsAt: hoursFromNow(15, 9, 30),
      doorsAt: hoursFromNow(15, 6, 30),
      venue: "Pier 45",
      address: "Hudson River Greenway at W 10th St",
      city: "Manhattan",
      state: "NY",
      coverUrl: "/images/first-light.jpg",
      accent: "#2F6FED",
      status: "published",
      featured: false,
      lineup: ["Bag drop from 6:30", "Pace groups for every speed", "Bottle-opener medal", "Brunch at the finish"],
      tiers: [
        { name: "5K Entry", description: "Race entry, bag drop, and a finish-line medal.", priceCents: 2800, quantity: 250, target: 103 },
        { name: "Run + Brunch", description: "5K entry plus a sit-down brunch at the finish.", priceCents: 5000, quantity: 80, target: 41 },
      ],
    },
    {
      id: "evt_grain",
      slug: "grain-glass",
      organizerId: "u_maya",
      title: "Grain & Glass",
      category: "Food & Drink",
      tagline: "A loose, lively tasting for anyone who has ever wanted to know why their wine tastes like a peach.",
      description:
        "Forget the jargon. Grain & Glass is a relaxed, standing tasting built around six wines, poured blind, with plenty of bread and cheese to keep things honest.\n\nNell Hart — sommelier, teacher, and enemy of wine snobbery — walks us through what we are smelling and tasting without a single mention of “minerality.” You will leave knowing a little more and worrying a little less.\n\nThe Cellar Session is a smaller group tasting afterwards, with three bottles that never make it to the shelves.",
      startsAt: hoursFromNow(25, 17, 0),
      endsAt: hoursFromNow(25, 20, 0),
      doorsAt: hoursFromNow(25, 16, 45),
      venue: "Ridley & Co.",
      address: "214 Franklin St",
      city: "Brooklyn",
      state: "NY",
      coverUrl: "/images/grain-glass.jpg",
      accent: "#8C2F39",
      status: "published",
      featured: false,
      lineup: ["Six pours, poured blind", "Natural wine 101 with Nell Hart", "Bread and cheese from Burrow", "Bottles to take home"],
      tiers: [
        { name: "Tasting Flight", description: "Six blind pours, bread, cheese, and a seat at the long bar.", priceCents: 5500, quantity: 60, target: 38 },
        { name: "Cellar Session", description: "The full tasting plus a 30-minute small-group session with three off-list bottles.", priceCents: 8500, quantity: 20, target: 14 },
      ],
    },
    {
      id: "evt_long-table",
      slug: "the-long-table",
      organizerId: "u_common",
      title: "The Long Table",
      category: "Food & Drink",
      tagline: "One table. Five courses. A winter menu cooked inches from your seat.",
      description:
        "The Long Table seats 36 people along a single stretch of oak in the back room at Marrow. Chef Imani Cole cooks in front of you, plates are passed family-style, and by course three you will know the names of the people on either side.\n\nThe menu changes with what is good that week: dark leafy things, slow-cooked things, citrus, and a dessert that has been described as “unreasonably good.” A welcome vermouth is included, and wine is available by the glass.\n\nTell us about allergies when you book. We will take care of you.",
      startsAt: hoursFromNow(32, 19, 0),
      endsAt: hoursFromNow(32, 22, 30),
      doorsAt: hoursFromNow(32, 18, 45),
      venue: "Marrow",
      address: "38 Orchard St",
      city: "Manhattan",
      state: "NY",
      coverUrl: "/images/long-table.jpg",
      accent: "#B4442F",
      status: "published",
      featured: false,
      lineup: ["Chef Imani Cole", "Five courses, family style", "Welcome vermouth", "Wine by the glass"],
      tiers: [
        { name: "Seat at the Table", description: "Five courses, welcome vermouth, and very good company.", priceCents: 9500, quantity: 36, target: 29 },
        { name: "Chef's Counter", description: "The best two seats in the room, right at the pass, with an extra course.", priceCents: 14500, quantity: 8, target: 5 },
      ],
      demoTickets: [{ tierIndex: 0, quantity: 2 }],
    },
    {
      id: "evt_field-notes",
      slug: "field-notes",
      organizerId: "u_fieldwork",
      title: "Field Notes",
      category: "Talks",
      tagline: "A one-day conference on making useful, beautiful things — and keeping your soul intact.",
      description:
        "Field Notes is a different kind of work conference: one stage, six talks, no panel filler, and a long lunch that is actually long. It is for designers, writers, builders, and anyone who makes things for a living and sometimes wonders why.\n\nTobias Wren gives the morning keynote on craft in a hurry. Mina Park talks about money without flinching. The afternoon is yours: choose a hands-on workshop or pull up a chair for open studio hours.\n\nBreakfast, lunch, and closing drinks are included. Bring a notebook.",
      startsAt: hoursFromNow(45, 9, 30),
      endsAt: hoursFromNow(45, 17, 30),
      doorsAt: hoursFromNow(45, 9, 0),
      venue: "The Invisible Dog",
      address: "51 Bergen St",
      city: "Brooklyn",
      state: "NY",
      coverUrl: "/images/field-notes.jpg",
      accent: "#3D6B5C",
      status: "published",
      featured: false,
      lineup: ["Tobias Wren — keynote", "Mina Park on money and making", "Afternoon workshops", "Closing drinks on the roof"],
      tiers: [
        { name: "Standard", description: "All talks, breakfast, lunch, and closing drinks.", priceCents: 8500, quantity: 300, target: 186 },
        { name: "Student", description: "Same full day, for students with a valid ID.", priceCents: 3500, quantity: 60, target: 38 },
        { name: "Workshop Pass", description: "Standard plus a hands-on afternoon workshop (materials included).", priceCents: 16000, quantity: 80, target: 52 },
      ],
      demoTickets: [
        { tierIndex: 0, quantity: 1 },
        { tierIndex: 2, quantity: 1 },
      ],
    },
    {
      id: "evt_celluloid",
      slug: "celluloid-city",
      organizerId: "u_kitchen",
      title: "Celluloid City",
      category: "Film",
      tagline: "An evening of 35mm city symphonies, followed by supper and a proper argument about the ending.",
      description:
        "Before cinema had a script, it had a city. Celluloid City gathers four rarely screened 35mm shorts from the 1920s and 30s — street markets, elevated trains, rain on pavement — and projects them the way they were meant to be seen.\n\nProgrammer Sal Ortiz introduces the films and stays for a Q&A afterwards. Then we move to the lobby for supper from the Kitchen Sink kitchen and a debate that will probably outlast the coffee.\n\nEvery ticket is a good seat. Bring a friend who talks back.",
      startsAt: hoursFromNow(54, 19, 30),
      endsAt: hoursFromNow(54, 23, 0),
      doorsAt: hoursFromNow(54, 19, 0),
      venue: "The Kingsland",
      address: "31-10 34th Ave",
      city: "Queens",
      state: "NY",
      coverUrl: "/images/celluloid.jpg",
      accent: "#E0A458",
      status: "published",
      featured: false,
      lineup: ["Four 35mm shorts", "Introduction and Q&A with Sal Ortiz", "Live piano accompaniment", "Supper in the lobby"],
      tiers: [
        { name: "Screening", description: "All four films, live piano, and the Q&A.", priceCents: 1600, quantity: 140, target: 67 },
        { name: "Screening + Supper", description: "The full screening plus supper and a reserved seat at the table.", priceCents: 3900, quantity: 30, target: 12 },
      ],
    },
    {
      id: "evt_paper-cuts",
      slug: "paper-cuts",
      organizerId: "u_maya",
      title: "Paper Cuts",
      category: "Arts & Culture",
      tagline: "A zine fair for the photocopier faithful.",
      description:
        "Forty tables of zines, comics, prints, and strange little books made by hand. Paper Cuts is our annual love letter to staples, toner, and people who make things after work.\n\nEarly entry gets you first pick and a tote bag. The fair ran from noon to six in the Pioneer Works main hall, with a risograph station and a very busy coffee cart.",
      startsAt: hoursFromNow(-24, 12, 0),
      endsAt: hoursFromNow(-24, 18, 0),
      doorsAt: hoursFromNow(-24, 11, 45),
      venue: "Pioneer Works",
      address: "159 Pioneer St",
      city: "Brooklyn",
      state: "NY",
      coverUrl: "/images/paper-cuts.jpg",
      accent: "#E0522F",
      status: "published",
      featured: false,
      past: true,
      lineup: ["40 independent tables", "Risograph station", "Early entry at 11", "Tote bags for the first 50"],
      tiers: [
        { name: "Day Pass", description: "General admission from noon.", priceCents: 1200, quantity: 200, target: 86 },
        { name: "Early Entry", description: "First pick from 11, plus a tote bag.", priceCents: 2000, quantity: 40, target: 22 },
      ],
    },
  ];

  const insertEvent = db.prepare(`
    INSERT INTO events
      (id, slug, organizer_id, title, category, tagline, description, starts_at, ends_at, doors_at, timezone,
       venue, address, city, state, cover_url, accent, status, featured, lineup, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'America/New_York', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertTier = db.prepare(`
    INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, 1)
  `);
  const insertOrder = db.prepare(`
    INSERT INTO orders
      (id, user_id, event_id, reference, subtotal_cents, fee_cents, total_cents, status, buyer_name, buyer_email, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, ?)
  `);
  const insertTicket = db.prepare(`
    INSERT INTO tickets (id, order_id, event_id, tier_id, code, attendee_name, checked_in_at, checkin_method, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const updateTierSold = db.prepare("UPDATE tiers SET sold = ? WHERE id = ?");

  let rngState = 20261216;
  const rnd = () => {
    rngState = (rngState * 1664525 + 1013904223) % 4294967296;
    return rngState / 4294967296;
  };

  db.exec("BEGIN");
  try {
    for (const event of events) {
      const createdAt = isoDaysAgo(event.past ? 45 : 22 + Math.floor(rnd() * 12));
      insertEvent.run(
        event.id, event.slug, event.organizerId, event.title, event.category, event.tagline,
        event.description, event.startsAt, event.endsAt, event.doorsAt, event.venue, event.address,
        event.city, event.state, event.coverUrl, event.accent, event.status, event.featured ? 1 : 0,
        JSON.stringify(event.lineup), createdAt,
      );

      const tierIds = event.tiers.map((_, index) => `${event.id}_tier_${index + 1}`);
      event.tiers.forEach((tier, index) => {
        insertTier.run(tierIds[index], event.id, tier.name, tier.description, tier.priceCents, tier.quantity, index);
      });

      const remainingTargets = event.tiers.map((tier) => tier.target);

      const addSeedOrder = (options: {
        userId: string | null;
        buyerName: string;
        buyerEmail: string;
        selections: { tierIndex: number; quantity: number }[];
        createdAt: string;
      }) => {
        const orderId = newId("ord");
        let subtotal = 0;
        let count = 0;
        for (const selection of options.selections) {
          subtotal += event.tiers[selection.tierIndex].priceCents * selection.quantity;
          count += selection.quantity;
        }
        const fee = feeFor(subtotal);
        insertOrder.run(
          orderId, options.userId, event.id, newOrderReference(), subtotal, fee, subtotal + fee,
          options.buyerName, options.buyerEmail, options.createdAt,
        );
        let cursor = 0;
        for (const selection of options.selections) {
          for (let i = 0; i < selection.quantity; i += 1) {
            let checkedInAt: string | null = null;
            if (event.past && (cursor % 8 !== 0)) {
              checkedInAt = new Date(
                new Date(event.startsAt).getTime() + (cursor * 97_000) % (3 * 3_600_000),
              ).toISOString();
            }
            insertTicket.run(
              newId("tkt"), orderId, event.id, tierIds[selection.tierIndex], newTicketCode(),
              options.buyerName, checkedInAt, checkedInAt ? "seed" : null, options.createdAt,
            );
            cursor += 1;
          }
        }
      };

      // Demo attendee tickets purchased through the wallet.
      if (event.demoTickets?.length) {
        for (const item of event.demoTickets) {
          remainingTargets[item.tierIndex] -= item.quantity;
        }
        addSeedOrder({
          userId: "u_maya",
          buyerName: "Maya Okafor",
          buyerEmail: "maya@entry.demo",
          selections: event.demoTickets,
          createdAt: isoDaysAgo(9),
        });
      }

      // Fill the rest of each tier with realistic orders.
      event.tiers.forEach((tier, tierIndex) => {
        let left = remainingTargets[tierIndex];
        let orderNumber = 0;
        while (left > 0) {
          const quantity = Math.min(left, orderNumber % 5 === 0 ? 2 : 1);
          const first = FIRST_NAMES[Math.floor(rnd() * FIRST_NAMES.length)];
          const last = LAST_NAMES[Math.floor(rnd() * LAST_NAMES.length)];
          const buyerName = `${first} ${last}`;
          const buyerEmail = `${first}.${last}${tierIndex}${orderNumber}@example.com`.toLowerCase();
          const daysBack = event.past ? 36 + rnd() * 8 : 1 + rnd() * 19;
          addSeedOrder({
            userId: null,
            buyerName,
            buyerEmail,
            selections: [{ tierIndex, quantity }],
            createdAt: isoDaysAgo(daysBack),
          });
          left -= quantity;
          orderNumber += 1;
        }
      });

      // Ensure the sold counter matches the generated tickets after seeding.
      event.tiers.forEach((tier, index) => {
        updateTierSold.run(tier.target, tierIds[index]);
      });
    }

    const insertDevice = db.prepare(`
      INSERT INTO scanner_devices
        (id, event_id, organizer_id, name, location, token, status, created_at, last_seen_at, last_checkin_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, NULL)
    `);
    insertDevice.run(
      "dev_gilded_main", "evt_gilded", "u_maya", "Main door", "Front entrance · 72 Wythe Ave", newScannerToken(),
      isoDaysAgo(8), isoDaysAgo(0.1),
    );
    insertDevice.run(
      "dev_gilded_courtyard", "evt_gilded", "u_maya", "Courtyard gate", "Rear courtyard", newScannerToken(),
      isoDaysAgo(8), null,
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/*  Mapping helpers                                                           */
/* -------------------------------------------------------------------------- */

function mapTiers(rows: TierRow[]): TicketTier[] {
  return rows.map((row) => {
    const bundleSize = row.bundle_size ?? 1;
    const capacity = row.quantity * bundleSize;
    const remainingBundles = Math.max(0, Math.floor((capacity - row.sold - (row.comp_sold ?? 0)) / bundleSize));
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      priceCents: row.price_cents,
      quantity: row.quantity,
      sold: row.sold,
      compSold: row.comp_sold ?? 0,
      remaining: remainingBundles,
      sortOrder: row.sort_order,
      bundleSize,
    };
  });
}

function groupTiers(rows: TierRow[]): Map<string, TicketTier[]> {
  const map = new Map<string, TicketTier[]>();
  for (const row of rows) {
    const list = map.get(row.event_id) ?? [];
    list.push(...mapTiers([row]));
    map.set(row.event_id, list);
  }
  return map;
}

function mapSummary(row: EventRow, tiers: TicketTier[]): EventSummary {
  const capacity = tiers.reduce((sum, tier) => sum + tier.quantity * tier.bundleSize, 0);
  const sold = tiers.reduce((sum, tier) => sum + tier.sold, 0);
  const remaining = Math.max(0, capacity - sold);
  const minPriceCents = tiers.length ? Math.min(...tiers.map((tier) => tier.priceCents)) : 0;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    tagline: row.tagline,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    timezone: row.timezone,
    venue: row.venue,
    address: row.address,
    city: row.city,
    state: row.state,
    coverUrl: row.cover_url,
    accent: row.accent,
    status: row.status,
    featured: Boolean(row.featured),
    seriesId: row.series_id ?? null,
    organizerName: row.organizer_name ?? "",
    minPriceCents,
    capacity,
    sold,
    remaining,
    soldOut: remaining <= 0,
  };
}

function mapDetail(row: EventRow, tiers: TicketTier[]): EventDetail {
  let lineup: string[] = [];
  try {
    const parsed = JSON.parse(row.lineup ?? "[]");
    if (Array.isArray(parsed)) lineup = parsed.filter((item): item is string => typeof item === "string");
  } catch {
    lineup = [];
  }
  const now = Date.now();
  return {
    ...mapSummary(row, tiers),
    description: row.description,
    address: row.address,
    doorsAt: row.doors_at,
    lineup,
    organizerId: row.organizer_id,
    organizerBio: row.organizer_bio ?? "",
    salesPaused: Boolean(row.sales_paused),
    tiers,
    isPast: new Date(row.ends_at).getTime() < now,
    ended: new Date(row.ends_at).getTime() < now,
  };
}

function mapAttendee(row: AttendeeRow): Attendee {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    tierName: row.tier_name,
    priceCents: row.price_cents,
    code: row.code,
    orderReference: row.order_reference,
    checkedInAt: row.checked_in_at,
  };
}

/* -------------------------------------------------------------------------- */
/*  Users & sessions                                                          */
/* -------------------------------------------------------------------------- */

export function findUserByEmail(email: string): UserWithHash | null {
  const db = getDb();
  const row = db.prepare("SELECT id, name, email, password_hash, bio, role FROM users WHERE email = ? COLLATE NOCASE").get(email.trim()) as unknown as
    | { id: string; name: string; email: string; password_hash: string; bio: string; role: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id, name: row.name, email: row.email, role: row.role as User["role"],
    passwordHash: row.password_hash, bio: row.bio,
  };
}

export function findUserById(id: string): User | null {
  const db = getDb();
  const row = db.prepare("SELECT id, name, email, role FROM users WHERE id = ?").get(id) as unknown as User | undefined;
  return row ? { id: row.id, name: row.name, email: row.email, role: row.role } : null;
}

export function createUser(name: string, email: string, passwordHash: string): User {
  const db = getDb();
  const id = newId("usr");
  db.prepare("INSERT INTO users (id, name, email, password_hash, bio, role, created_at) VALUES (?, ?, ?, ?, '', 'user', ?)").run(
    id, name.trim(), email.trim().toLowerCase(), passwordHash, new Date().toISOString(),
  );
  return { id, name: name.trim(), email: email.trim().toLowerCase(), role: "user" };
}

export function createSession(userId: string): string {
  const db = getDb();
  const token = randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 86_400_000);
  db.prepare("INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
    token, userId, expires.toISOString(), now.toISOString(),
  );
  return token;
}

export function getUserBySessionToken(token: string): User | null {
  if (!token) return null;
  const db = getDb();
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ?
      AND NOT EXISTS (
        SELECT 1 FROM blocks b
        WHERE (b.kind = 'user' AND b.value = u.id)
           OR (b.kind = 'email' AND lower(b.value) = lower(u.email))
      )
  `).get(token, new Date().toISOString()) as unknown as User | undefined;
  return row ? { id: row.id, name: row.name, email: row.email, role: row.role } : null;
}

export function deleteSession(token: string) {
  if (!token) return;
  getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

/* -------------------------------------------------------------------------- */
/*  Passwordless auth helpers                                                 */
/* -------------------------------------------------------------------------- */

export function findUserContactsByIdentifier(identifier: string): { userId: string; email: string; phone: string } | null {
  const db = getDb();
  const v = identifier.trim().toLowerCase();
  const row = db.prepare("SELECT id, email, phone FROM users WHERE email = ? OR phone = ?").get(v, identifier.trim()) as
    | { id: string; email: string; phone: string }
    | undefined;
  if (!row) return null;
  return { userId: row.id, email: row.email ?? "", phone: row.phone ?? "" };
}

export function findUserByPhone(phone: string): UserWithHash | null {
  const db = getDb();
  const row = db.prepare("SELECT id, name, email, password_hash, bio, role, phone FROM users WHERE phone = ?").get(phone.trim()) as unknown as
    | { id: string; name: string; email: string; password_hash: string; bio: string; role: string; phone: string }
    | undefined;
  if (!row) return null;
  return {
    id: row.id, name: row.name, email: row.email, role: row.role as User["role"],
    passwordHash: row.password_hash, bio: row.bio,
  };
}

export function createUserPasswordless(params: { name: string; email?: string; phone?: string }): User {
  const db = getDb();
  const id = newId("usr");
  const email = (params.email ?? "").trim().toLowerCase();
  const phone = (params.phone ?? "").trim();
  const name = params.name.trim();
  db.prepare("INSERT INTO users (id, name, email, password_hash, bio, role, phone, email_verified, created_at) VALUES (?, ?, ?, '', '', 'user', ?, ?, ?)").run(
    id, name, email, phone, email ? 1 : 0, new Date().toISOString(),
  );
  // If phone provided and verified via OTP, mark verified by caller separately.
  return { id, name, email, role: "user" };
}

export function createOtpCode(identifier: string, codeHash: string, purpose: string, expiresAt: string): string {
  const db = getDb();
  const id = newId("otp");
  db.prepare("INSERT INTO otp_codes (id, identifier, code_hash, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    id, identifier.trim().toLowerCase(), codeHash, purpose, expiresAt, new Date().toISOString(),
  );
  return id;
}

export function findLatestOtp(identifier: string, purpose: string): { id: string; codeHash: string; expiresAt: string; attempts: number; usedAt: string | null } | null {
  const db = getDb();
  const row = db.prepare(
    "SELECT id, code_hash, expires_at, attempts, used_at FROM otp_codes WHERE identifier = ? COLLATE NOCASE AND purpose = ? ORDER BY created_at DESC LIMIT 1",
  ).get(identifier.trim().toLowerCase(), purpose) as unknown as
    | { id: string; code_hash: string; expires_at: string; attempts: number; used_at: string | null }
    | undefined;
  if (!row) return null;
  return { id: row.id, codeHash: row.code_hash, expiresAt: row.expires_at, attempts: row.attempts, usedAt: row.used_at };
}

export function markOtpUsed(id: string) {
  getDb().prepare("UPDATE otp_codes SET used_at = ? WHERE id = ?").run(new Date().toISOString(), id);
}

export function incrementOtpAttempts(id: string) {
  getDb().prepare("UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?").run(id);
}

export function countRecentOtps(identifier: string, purpose: string, since: string): number {
  const db = getDb();
  const row = db.prepare(
    "SELECT COUNT(*) AS c FROM otp_codes WHERE identifier = ? COLLATE NOCASE AND purpose = ? AND created_at >= ?",
  ).get(identifier.trim().toLowerCase(), purpose, since) as unknown as { c: number };
  return row?.c ?? 0;
}

export function createPasskey(params: { userId: string; credentialId: string; publicKey: string; counter: number; transports: string }): void {
  const db = getDb();
  db.prepare("INSERT INTO passkeys (id, user_id, credential_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    newId("pk"), params.userId, params.credentialId, params.publicKey, params.counter, params.transports, new Date().toISOString(),
  );
}

export function findPasskeysByUser(userId: string): { id: string; credentialId: string; publicKey: string; counter: number; transports: string }[] {
  const db = getDb();
  const rows = db.prepare("SELECT id, credential_id, public_key, counter, transports FROM passkeys WHERE user_id = ?").all(userId) as unknown as
    { id: string; credential_id: string; public_key: string; counter: number; transports: string }[];
  return rows.map((r) => ({ id: r.id, credentialId: r.credential_id, publicKey: r.public_key, counter: r.counter, transports: r.transports }));
}

export function findPasskeyByCredentialId(credentialId: string): { id: string; userId: string; credentialId: string; publicKey: string; counter: number; transports: string } | null {
  const db = getDb();
  const row = db.prepare("SELECT id, user_id, credential_id, public_key, counter, transports FROM passkeys WHERE credential_id = ?").get(credentialId) as unknown as
    | { id: string; user_id: string; credential_id: string; public_key: string; counter: number; transports: string }
    | undefined;
  if (!row) return null;
  return { id: row.id, userId: row.user_id, credentialId: row.credential_id, publicKey: row.public_key, counter: row.counter, transports: row.transports };
}

export function deletePasskey(id: string, userId: string) {
  getDb().prepare("DELETE FROM passkeys WHERE id = ? AND user_id = ?").run(id, userId);
}

export function updatePasskeyCounter(credentialId: string, counter: number) {
  getDb().prepare("UPDATE passkeys SET counter = ? WHERE credential_id = ?").run(counter, credentialId);
}

export function storeChallenge(token: string, userId: string | null, challenge: string, kind: string, expiresAt: string) {
  const db = getDb();
  db.prepare("INSERT OR REPLACE INTO webauthn_challenges (token, user_id, challenge, kind, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    token, userId, challenge, kind, expiresAt, new Date().toISOString(),
  );
}

export function findChallenge(token: string): { userId: string | null; challenge: string; kind: string; expiresAt: string } | null {
  const db = getDb();
  const row = db.prepare("SELECT user_id, challenge, kind, expires_at FROM webauthn_challenges WHERE token = ?").get(token) as unknown as
    | { user_id: string | null; challenge: string; kind: string; expires_at: string }
    | undefined;
  if (!row) return null;
  return { userId: row.user_id, challenge: row.challenge, kind: row.kind, expiresAt: row.expires_at };
}

export function deleteChallenge(token: string) {
  getDb().prepare("DELETE FROM webauthn_challenges WHERE token = ?").run(token);
}

export function isPhoneVerified(userId: string): boolean {
  const row = getDb().prepare("SELECT phone_verified FROM users WHERE id = ?").get(userId) as { phone_verified: number } | undefined;
  return !!row && row.phone_verified === 1;
}

export function markPhoneVerified(userId: string, phone: string) {
  getDb().prepare("UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?").run(phone, userId);
}

export function markEmailVerified(userId: string) {
  getDb().prepare("UPDATE users SET email_verified = 1 WHERE id = ?").run(userId);
}

/* -------------------------------------------------------------------------- */
/*  Public event queries                                                      */
/* -------------------------------------------------------------------------- */

export function getPublicEventSummaries(): EventSummary[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name
    FROM events e JOIN users u ON u.id = e.organizer_id
    WHERE e.status = 'published'
    ORDER BY e.starts_at ASC
  `).all() as unknown as EventRow[];
  const tierRows = db.prepare("SELECT * FROM tiers ORDER BY sort_order ASC, rowid ASC").all() as unknown as TierRow[];
  const tierMap = groupTiers(tierRows);
  const now = Date.now();
  return rows
    .filter((row) => new Date(row.ends_at).getTime() > now)
    .map((row) => mapSummary(row, tierMap.get(row.id) ?? []));
}

export function getSavedEventSummaries(userId: string): EventSummary[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name
    FROM saved_events s JOIN events e ON e.id = s.event_id JOIN users u ON u.id = e.organizer_id
    WHERE s.user_id = ? AND e.status = 'published'
    ORDER BY s.created_at DESC
  `).all(userId) as unknown as EventRow[];
  const tierRows = db.prepare("SELECT * FROM tiers ORDER BY sort_order ASC, rowid ASC").all() as unknown as TierRow[];
  const tierMap = groupTiers(tierRows);
  return rows.map((row) => mapSummary(row, tierMap.get(row.id) ?? []));
}

export function saveEvent(userId: string, eventId: string): void {
  const db = getDb();
  db.prepare("INSERT OR IGNORE INTO saved_events (user_id, event_id, created_at) VALUES (?, ?, ?)").run(
    userId,
    eventId,
    new Date().toISOString(),
  );
}

export function unsaveEvent(userId: string, eventId: string): void {
  const db = getDb();
  db.prepare("DELETE FROM saved_events WHERE user_id = ? AND event_id = ?").run(userId, eventId);
}

export function isEventSaved(userId: string, eventId: string): boolean {
  const db = getDb();
  const row = db.prepare("SELECT 1 FROM saved_events WHERE user_id = ? AND event_id = ?").get(userId, eventId);
  return !!row;
}

export function getEventDetailById(id: string): EventDetail | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name, u.bio AS organizer_bio
    FROM events e JOIN users u ON u.id = e.organizer_id
    WHERE e.id = ? AND e.status = 'published'
  `).get(id) as unknown as EventRow | undefined;
  if (!row) return null;
  const tiers = db.prepare("SELECT * FROM tiers WHERE event_id = ? ORDER BY sort_order ASC, rowid ASC").all(row.id) as unknown as TierRow[];
  return mapDetail(row, mapTiers(tiers));
}

export function getEventDetailBySlug(slug: string): EventDetail | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name, u.bio AS organizer_bio
    FROM events e JOIN users u ON u.id = e.organizer_id
    WHERE e.slug = ? AND e.status = 'published'
  `).get(slug) as unknown as EventRow | undefined;
  if (!row) return null;
  const tiers = db.prepare("SELECT * FROM tiers WHERE event_id = ? ORDER BY sort_order ASC, rowid ASC").all(row.id) as unknown as TierRow[];
  return mapDetail(row, mapTiers(tiers));
}

export function getOwnedEvent(id: string, organizerId: string): EventDetail | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name, u.bio AS organizer_bio
    FROM events e JOIN users u ON u.id = e.organizer_id
    WHERE e.id = ? AND e.organizer_id = ?
  `).get(id, organizerId) as unknown as EventRow | undefined;
  if (!row) return null;
  const tiers = db.prepare("SELECT * FROM tiers WHERE event_id = ? ORDER BY sort_order ASC, rowid ASC").all(row.id) as unknown as TierRow[];
  return mapDetail(row, mapTiers(tiers));
}

/* -------------------------------------------------------------------------- */
/*  Organizer queries & mutations                                             */
/* -------------------------------------------------------------------------- */

export function getOrganizerEvents(organizerId: string): OrganizerEvent[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name
    FROM events e JOIN users u ON u.id = e.organizer_id
    WHERE e.organizer_id = ?
  `).all(organizerId) as unknown as EventRow[];
  const tierRows = db.prepare(`
    SELECT t.* FROM tiers t JOIN events e ON e.id = t.event_id
    WHERE e.organizer_id = ? ORDER BY t.sort_order ASC, t.rowid ASC
  `).all(organizerId) as unknown as TierRow[];
  const tierMap = groupTiers(tierRows);
  const checkinRows = db.prepare(`
    SELECT t.event_id, COUNT(*) AS count
    FROM tickets t JOIN events e ON e.id = t.event_id
    WHERE e.organizer_id = ? AND t.checked_in_at IS NOT NULL
    GROUP BY t.event_id
  `).all(organizerId) as unknown as { event_id: string; count: number }[];
  const checkinMap = new Map(checkinRows.map((row) => [row.event_id, row.count]));
  const now = Date.now();

  return rows
    .map((row) => {
      const tiers = tierMap.get(row.id) ?? [];
      const summary = mapSummary(row, tiers);
      return {
        ...summary,
        grossCents: tiers.reduce((sum, tier) => sum + tier.priceCents * tier.sold, 0),
        checkedIn: checkinMap.get(row.id) ?? 0,
        isPast: new Date(row.ends_at).getTime() < now,
      };
    })
    .sort((a, b) => {
      if (a.isPast !== b.isPast) return a.isPast ? 1 : -1;
      const diff = new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
      return a.isPast ? -diff : diff;
    });
}

export function getAttendees(eventId: string): Attendee[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT t.id, t.attendee_name AS name, o.buyer_email AS email, tr.name AS tier_name, tr.price_cents,
           t.code, o.reference AS order_reference, t.checked_in_at
    FROM tickets t
    JOIN tiers tr ON tr.id = t.tier_id
    JOIN orders o ON o.id = t.order_id
    WHERE t.event_id = ?
    ORDER BY (t.checked_in_at IS NOT NULL) ASC, t.rowid DESC
  `).all(eventId) as unknown as AttendeeRow[];
  return rows.map(mapAttendee);
}

export function createEvent(organizerId: string, input: EventInput): { id: string; slug: string } {
  const db = getDb();
  const id = newId("evt");
  const base = slugify(input.title) || "event";
  const slug = `${base}-${randomBytes(2).toString("hex")}`;
  const now = new Date().toISOString();

  if (input.seriesId) {
    const series = db.prepare("SELECT id FROM event_series WHERE id = ? AND organizer_id = ?").get(input.seriesId, organizerId);
    if (!series) throw new AppError("That series does not belong to you.", 403);
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`
      INSERT INTO events
        (id, slug, organizer_id, title, category, tagline, description, starts_at, ends_at, doors_at, timezone,
         venue, address, city, state, cover_url, accent, status, featured, series_id, lineup, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      id, slug, organizerId, input.title, input.category, input.tagline, input.description,
      input.startsAt, input.endsAt, input.doorsAt ?? null, input.timezone ?? "America/New_York",
      input.venue, input.address, input.city, input.state, input.coverUrl, input.accent,
      input.status, input.seriesId ?? null, JSON.stringify(input.lineup), now,
    );
    const insertTier = db.prepare(`
      INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);
    input.tiers.forEach((tier, index) => {
      insertTier.run(newId("tier"), id, tier.name, tier.description, tier.priceCents, tier.quantity, index, tier.bundleSize ?? 1);
    });
    db.prepare("UPDATE users SET role = 'organizer' WHERE id = ? AND role = 'user'").run(organizerId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { id, slug };
}

export function updateEvent(eventId: string, organizerId: string, input: EventInput): { id: string; slug: string } {
  const db = getDb();
  const event = db.prepare("SELECT id, slug FROM events WHERE id = ? AND organizer_id = ?").get(eventId, organizerId) as unknown as
    | { id: string; slug: string }
    | undefined;
  if (!event) throw new AppError("Event not found.", 404);
  if (input.seriesId) {
    const series = db.prepare("SELECT id FROM event_series WHERE id = ? AND organizer_id = ?").get(input.seriesId, organizerId);
    if (!series) throw new AppError("That series does not belong to you.", 403);
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(`
      UPDATE events SET
        title = ?, category = ?, tagline = ?, description = ?, starts_at = ?, ends_at = ?, doors_at = ?,
        timezone = ?, venue = ?, address = ?, city = ?, state = ?, cover_url = ?, accent = ?, status = ?,
        series_id = ?, lineup = ?
      WHERE id = ? AND organizer_id = ?
    `).run(
      input.title, input.category, input.tagline, input.description, input.startsAt, input.endsAt,
      input.doorsAt ?? null, input.timezone ?? "America/New_York", input.venue, input.address, input.city,
      input.state, input.coverUrl, input.accent, input.status,
      input.seriesId ?? null, JSON.stringify(input.lineup),
      eventId, organizerId,
    );

    const existing = db.prepare("SELECT * FROM tiers WHERE event_id = ? ORDER BY sort_order ASC, rowid ASC").all(eventId) as unknown as TierRow[];
    const existingById = new Map(existing.map((row) => [row.id, row]));
    const keptIds = new Set<string>();

    input.tiers.forEach((tier, index) => {
      const match = tier.id ? existingById.get(tier.id) : undefined;
      if (match) {
        if (tier.quantity < match.sold) {
          throw new AppError(
            `“${match.name}” already has ${match.sold} tickets sold. Capacity cannot be lower than that.`,
            409,
          );
        }
        db.prepare(`
          UPDATE tiers SET name = ?, description = ?, price_cents = ?, quantity = ?, sort_order = ?, bundle_size = ?
          WHERE id = ? AND event_id = ?
        `).run(tier.name, tier.description, tier.priceCents, tier.quantity, index, tier.bundleSize ?? 1, match.id, eventId);
        keptIds.add(match.id);
      } else {
        const newTierId = newId("tier");
        db.prepare(`
          INSERT INTO tiers (id, event_id, name, description, price_cents, quantity, sold, sort_order, bundle_size)
          VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
        `).run(newTierId, eventId, tier.name, tier.description, tier.priceCents, tier.quantity, index, tier.bundleSize ?? 1);
        keptIds.add(newTierId);
      }
    });

    for (const row of existing) {
      if (keptIds.has(row.id)) continue;
      if (row.sold > 0) {
        throw new AppError(
          `“${row.name}” already has ${row.sold} tickets sold. Keep the ticket type and reduce its capacity instead.`,
          409,
        );
      }
      db.prepare("DELETE FROM tiers WHERE id = ? AND event_id = ?").run(row.id, eventId);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { id: event.id, slug: event.slug };
}

export function updateEventStatus(
  eventId: string,
  organizerId: string,
  status: "draft" | "published",
): { id: string; slug: string } {
  const db = getDb();
  const event = db.prepare("SELECT id, slug FROM events WHERE id = ? AND organizer_id = ?").get(eventId, organizerId) as unknown as
    | { id: string; slug: string }
    | undefined;
  if (!event) throw new AppError("Event not found.", 404);
  if (status === "published") {
    const count = db.prepare("SELECT COUNT(*) AS count FROM tiers WHERE event_id = ?").get(eventId) as unknown as { count: number };
    if (count.count < 1) throw new AppError("Add at least one ticket type before publishing.", 409);
  }
  db.prepare("UPDATE events SET status = ? WHERE id = ? AND organizer_id = ?").run(status, eventId, organizerId);
  return event;
}

/* -------------------------------------------------------------------------- */
/*  Orders, tickets, check-in                                                 */
/* -------------------------------------------------------------------------- */

export function createOrder(
  userId: string,
  buyerName: string,
  buyerEmail: string,
  eventId: string,
  items: CheckoutItem[],
  payment?: { reference?: string; provider?: string },
  extras?: { addons?: { merchItemId?: string; name: string; quantity: number; unitPriceCents: number }[]; donationCents?: number },
): OrderConfirmation {
  const db = getDb();
  const event = db.prepare("SELECT id, title, status, sales_paused, ends_at FROM events WHERE id = ?").get(eventId) as unknown as
    | { id: string; title: string; status: string; sales_paused: number; ends_at: string }
    | undefined;
  if (!event || event.status !== "published") throw new AppError("This event is not available.", 404);
  if (new Date(event.ends_at).getTime() <= Date.now()) {
    throw new AppError("Ticket sales for this event have closed.", 409);
  }
  if (event.sales_paused) {
    throw new AppError("Ticket sales are paused by the organizer.", 409);
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const resolvedItems: { tier: TierRow; quantity: number }[] = [];
    let subtotal = 0;
    let totalQuantity = 0;

    for (const item of items) {
      const tier = db.prepare("SELECT * FROM tiers WHERE id = ? AND event_id = ?").get(item.tierId, eventId) as unknown as
        | TierRow
        | undefined;
      if (!tier) throw new AppError("One of the selected ticket types no longer exists.", 409);
      const bundleSize = tier.bundle_size ?? 1;
      const capacity = tier.quantity * bundleSize;
      const remaining = Math.max(0, Math.floor((capacity - tier.sold - (tier.comp_sold ?? 0)) / bundleSize));
      if (item.quantity > remaining) {
        throw new AppError(
          remaining === 0
            ? `${tier.name} is sold out.`
            : `Only ${remaining} ${tier.name} ticket${remaining === 1 ? "" : "s"} left.`,
          409,
        );
      }
      totalQuantity += item.quantity;
      if (totalQuantity > MAX_TICKETS_PER_ORDER) {
        throw new AppError(`You can order up to ${MAX_TICKETS_PER_ORDER} tickets at a time.`, 409);
      }
      let unitPrice =
        tier.early_bird_price_cents != null && tier.early_bird_until && new Date(tier.early_bird_until).getTime() > Date.now()
          ? tier.early_bird_price_cents
          : tier.price_cents;
      subtotal += unitPrice * item.quantity;
      resolvedItems.push({ tier, quantity: item.quantity });
    }

    const addons = extras?.addons ?? [];
    const donationCents = extras?.donationCents ?? 0;
    let merchSubtotal = 0;
    for (const a of addons) {
      if (a.merchItemId) {
        const item = db.prepare("SELECT id, stock, price_cents FROM merch_items WHERE id = ? AND event_id = ?").get(a.merchItemId, eventId) as { id: string; stock: number; price_cents: number } | undefined;
        if (!item) throw new AppError("A selected merch item no longer exists.", 409);
        if (a.quantity > item.stock) throw new AppError("Not enough stock for a selected merch item.", 409);
      }
      merchSubtotal += a.unitPriceCents * a.quantity;
    }
    const combinedSubtotal = subtotal + merchSubtotal + donationCents;
    const feeCents = feeFor(subtotal + merchSubtotal);
    const totalCents = subtotal + merchSubtotal + donationCents + feeCents;
    const riskScore = totalQuantity >= 8 ? 60 : totalQuantity >= 4 ? 30 : 0;
    const orderId = newId("ord");
    const reference = newOrderReference();
    const createdAt = new Date().toISOString();

    // Idempotency: if this payment reference already finalized, return the existing order.
    if (payment?.reference) {
      const existing = db.prepare("SELECT id FROM orders WHERE paystack_reference = ?").get(payment.reference) as unknown as { id: string } | undefined;
      if (existing) {
        // Return a minimal confirmation; caller should re-fetch if needed.
        const row = db.prepare("SELECT reference, subtotal_cents, fee_cents, total_cents FROM orders WHERE id = ?").get(existing.id) as unknown as {
          reference: string; subtotal_cents: number; fee_cents: number; total_cents: number;
        };
        const tks = db.prepare("SELECT t.id, t.code, t.attendee_name, tr.name AS tier_name FROM tickets t JOIN tiers tr ON tr.id = t.tier_id WHERE t.order_id = ?").all(existing.id) as unknown as { id: string; code: string; attendee_name: string; tier_name: string }[];
        return {
          orderId: existing.id,
          reference: row.reference,
          subtotalCents: row.subtotal_cents,
          feeCents: row.fee_cents,
          totalCents: row.total_cents,
          tickets: tks.map((t) => ({ id: t.id, code: t.code, attendeeName: t.attendee_name, tierName: t.tier_name ?? "Ticket", checkedInAt: null })),
        };
      }
    }

    db.prepare(`
      INSERT INTO orders
        (id, user_id, event_id, reference, subtotal_cents, fee_cents, total_cents, status, payment_status, buyer_name, buyer_email, created_at, paystack_reference, payment_provider, risk_score)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', 'paid', ?, ?, ?, ?, ?, ?)
    `).run(orderId, userId, eventId, reference, subtotal, feeCents, totalCents, buyerName, buyerEmail, createdAt, payment?.reference ?? null, payment?.provider ?? "paystack", riskScore);

    const insertTicket = db.prepare(`
      INSERT INTO tickets (id, order_id, event_id, tier_id, code, attendee_name, checked_in_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    const tickets: OrderConfirmation["tickets"] = [];
    for (const { tier, quantity } of resolvedItems) {
      const bundleSize = tier.bundle_size ?? 1;
      const admissions = quantity * bundleSize;
      for (let i = 0; i < admissions; i += 1) {
        const ticketId = newId("tkt");
        const code = newTicketCode();
        insertTicket.run(ticketId, orderId, eventId, tier.id, code, buyerName, createdAt);
        tickets.push({ id: ticketId, code, attendeeName: buyerName, tierName: tier.name, checkedInAt: null });
      }
      db.prepare("UPDATE tiers SET sold = sold + ? WHERE id = ?").run(quantity * bundleSize, tier.id);
    }

    const insertAddon = db.prepare(`
      INSERT INTO order_addons (id, order_id, kind, merch_item_id, name, quantity, unit_price_cents, total_cents, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of addons) {
      insertAddon.run(newId("add"), orderId, "merch", a.merchItemId ?? null, a.name, a.quantity, a.unitPriceCents, a.unitPriceCents * a.quantity, createdAt);
      if (a.merchItemId) {
        db.prepare("UPDATE merch_items SET stock = stock - ? WHERE id = ?").run(a.quantity, a.merchItemId);
      }
    }
    if (donationCents > 0) {
      insertAddon.run(newId("add"), orderId, "donation", null, "Donation / tip", 1, donationCents, donationCents, createdAt);
    }

    db.prepare(`
      INSERT INTO delivery_queue (id, channel, recipient, subject, payload, status, attempts, next_retry_at, created_at, updated_at)
      VALUES (?, 'email', ?, 'Your tickets', ?, 'pending', 0, ?, ?, ?)
    `).run(newId("del"), buyerEmail, JSON.stringify({ orderId, reference }), createdAt, createdAt, createdAt);

    db.exec("COMMIT");
    return { orderId, reference, subtotalCents: subtotal, feeCents, totalCents, tickets };
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Transaction was already rolled back.
    }
    throw error;
  }
}

export function issueCompTickets(
  organizerId: string,
  eventId: string,
  tierId: string,
  quantity: number,
  attendeeName: string,
): { orderId: string; tickets: { id: string; code: string; attendeeName: string; tierName: string; checkedInAt: string | null }[] } {
  const db = getDb();
  const event = db.prepare("SELECT id, title, status FROM events WHERE id = ? AND organizer_id = ?").get(eventId, organizerId) as unknown as
    | { id: string; title: string; status: string }
    | undefined;
  if (!event) throw new AppError("Event not found.", 404);
  const organizer = db.prepare("SELECT name, email FROM users WHERE id = ?").get(organizerId) as { name: string; email: string } | undefined;
  const organizerEmail = organizer?.email ?? "";
  const organizerName = organizer?.name ?? attendeeName;
  const tier = db.prepare("SELECT * FROM tiers WHERE id = ? AND event_id = ?").get(tierId, eventId) as unknown as TierRow | undefined;
  if (!tier) throw new AppError("Ticket type not found.", 404);
  if (quantity < 1 || quantity > 20) throw new AppError("Choose between 1 and 20 comp tickets.", 400);

  const COMP_LIMIT = 10;
  const existingComp = db.prepare("SELECT COALESCE(SUM(comp_sold),0) AS c FROM tiers WHERE event_id = ?").get(eventId) as unknown as { c: number };
  if ((existingComp.c ?? 0) + quantity > COMP_LIMIT) {
    throw new AppError(`Comp ticket limit reached. You can issue up to ${COMP_LIMIT} comp tickets per event.`, 409);
  }

  const bundleSize = tier.bundle_size ?? 1;
  const capacity = tier.quantity * bundleSize;
  const remaining = Math.max(0, Math.floor((capacity - tier.sold - (tier.comp_sold ?? 0)) / bundleSize));
  if (quantity > remaining) {
    throw new AppError(
      remaining === 0 ? "No capacity left for comp tickets." : `Only ${remaining} comp ticket${remaining === 1 ? "" : "s"} can be issued.`,
      409,
    );
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const orderId = newId("ord");
    const reference = `COMP-${newId("cmp").slice(0, 6)}`;
    const createdAt = new Date().toISOString();
    db.prepare(`
      INSERT INTO orders (id, user_id, event_id, reference, subtotal_cents, fee_cents, total_cents, status, payment_status, buyer_name, buyer_email, created_at, payment_provider)
      VALUES (?, ?, ?, ?, 0, 0, 0, 'paid', 'comp', ?, ?, ?, 'comp')
    `).run(orderId, organizerId, eventId, reference, organizerName, organizerEmail, createdAt);

    const insertTicket = db.prepare(`
      INSERT INTO tickets (id, order_id, event_id, tier_id, code, attendee_name, checked_in_at, created_at, comp)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 1)
    `);
    const tickets: { id: string; code: string; attendeeName: string; tierName: string; checkedInAt: string | null }[] = [];
    const admissions = quantity * bundleSize;
    for (let i = 0; i < admissions; i += 1) {
      const ticketId = newId("tkt");
      const code = newTicketCode();
      insertTicket.run(ticketId, orderId, eventId, tier.id, code, attendeeName, createdAt);
      tickets.push({ id: ticketId, code, attendeeName, tierName: tier.name, checkedInAt: null });
    }
    db.prepare("UPDATE tiers SET comp_sold = comp_sold + ? WHERE id = ?").run(quantity * bundleSize, tier.id);
    db.exec("COMMIT");
    return { orderId, tickets };
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch {}
    throw error;
  }
}

export function applyRefund(
  orderId: string,
  amountCents: number,
  ticketIds: string[] = [],
): { orderId: string; refundedCents: number; status: string } {
  const db = getDb();
  const order = db.prepare("SELECT id, event_id, total_cents, refunded_cents, status FROM orders WHERE id = ?").get(orderId) as unknown as
    | { id: string; event_id: string; total_cents: number; refunded_cents: number; status: string }
    | undefined;
  if (!order) throw new AppError("Order not found.", 404);
  const newRefunded = (order.refunded_cents ?? 0) + amountCents;
  const fullyRefunded = newRefunded >= order.total_cents;
  const status = fullyRefunded ? "refunded" : "partially_refunded";
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      "UPDATE orders SET refunded_cents = ?, refunded_at = ?, status = CASE WHEN ? = 1 THEN 'refunded' ELSE status END, payment_status = ? WHERE id = ?",
    ).run(newRefunded, new Date().toISOString(), fullyRefunded ? 1 : 0, status === "refunded" ? "refunded" : "partially_refunded", orderId);
    if (ticketIds.length) {
      const stmt = db.prepare("UPDATE tickets SET status = 'refunded', refunded_at = ? WHERE id = ?");
      const now = new Date().toISOString();
      for (const tid of ticketIds) stmt.run(now, tid);
      // sold is tracked in admissions, so decrement per refunded admission.
      const tierCounts = new Map<string, number>();
      for (const tid of ticketIds) {
        const t = db.prepare("SELECT tier_id FROM tickets WHERE id = ?").get(tid) as unknown as { tier_id: string } | undefined;
        if (t) tierCounts.set(t.tier_id, (tierCounts.get(t.tier_id) ?? 0) + 1);
      }
      for (const [tierId, count] of tierCounts) {
        db.prepare("UPDATE tiers SET sold = MAX(0, sold - ?) WHERE id = ?").run(count, tierId);
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch {}
    throw e;
  }
  try {
    const ev = db.prepare("SELECT title FROM events WHERE id = ?").get(order.event_id) as { title: string } | undefined;
    if (ev) {
      import("@/lib/waitlist").then(({ notifyWaitlist }) => void notifyWaitlist(order.event_id, ev.title)).catch(() => {});
    }
  } catch {}
  return { orderId, refundedCents: newRefunded, status };
}

export function getOrderByPaymentReference(reference: string) {
  const db = getDb();
  return db.prepare("SELECT * FROM orders WHERE paystack_reference = ?").get(reference) as unknown as OrderRow | undefined;
}

export function getWalletOrders(userId: string): WalletOrder[] {
  const db = getDb();
  const orders = db.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC").all(userId) as unknown as OrderRow[];
  if (orders.length === 0) return [];
  const tickets = db.prepare(`
    SELECT t.*, tr.name AS tier_name, tr.price_cents
    FROM tickets t
    JOIN tiers tr ON tr.id = t.tier_id
    JOIN orders o ON o.id = t.order_id
    WHERE o.user_id = ?
    ORDER BY t.rowid ASC
  `).all(userId) as unknown as TicketRow[];

  const eventRows = db.prepare(`
    SELECT e.*, COALESCE(NULLIF(u.org_name, ''), u.name) AS organizer_name FROM events e JOIN users u ON u.id = e.organizer_id
  `).all() as unknown as EventRow[];
  const tierRows = db.prepare("SELECT * FROM tiers ORDER BY sort_order ASC, rowid ASC").all() as unknown as TierRow[];
  const tierMap = groupTiers(tierRows);
  const eventMap = new Map(eventRows.map((row) => [row.id, mapSummary(row, tierMap.get(row.id) ?? [])]));

  const ticketsByOrder = new Map<string, WalletOrder["tickets"]>();
  for (const ticket of tickets) {
    const list = ticketsByOrder.get(ticket.order_id) ?? [];
    list.push({
      id: ticket.id,
      code: ticket.code,
      attendeeName: ticket.attendee_name,
      tierName: ticket.tier_name ?? "Ticket",
      checkedInAt: ticket.checked_in_at,
      priceCents: ticket.price_cents ?? 0,
    });
    ticketsByOrder.set(ticket.order_id, list);
  }

  const result: WalletOrder[] = [];
  for (const order of orders) {
    const event = eventMap.get(order.event_id);
    if (!event) continue;
    result.push({
      id: order.id,
      reference: order.reference,
      createdAt: order.created_at,
      totalCents: order.total_cents,
      event,
      tickets: ticketsByOrder.get(order.id) ?? [],
    });
  }
  return result;
}

export function getTicketForCalendar(ticketId: string, userId: string): { ticket: WalletTicket; event: EventSummary } | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT t.*, tr.name AS tier_name, tr.price_cents
    FROM tickets t
    JOIN orders o ON o.id = t.order_id
    JOIN tiers tr ON tr.id = t.tier_id
    WHERE t.id = ? AND o.user_id = ?
  `).get(ticketId, userId) as unknown as TicketRow | undefined;
  if (!row) return null;
  for (const order of getWalletOrders(userId)) {
    if (order.event.id !== row.event_id) continue;
    const ticket = order.tickets.find((item) => item.id === ticketId);
    if (ticket) return { ticket, event: order.event };
  }
  return null;
}

export function setEventSalesPaused(
  eventId: string,
  organizerId: string,
  paused: boolean,
): { id: string; salesPaused: boolean } {
  const db = getDb();
  const event = db.prepare("SELECT id FROM events WHERE id = ? AND organizer_id = ?").get(eventId, organizerId) as unknown as
    | { id: string }
    | undefined;
  if (!event) throw new AppError("Event not found.", 404);
  db.prepare("UPDATE events SET sales_paused = ? WHERE id = ? AND organizer_id = ?").run(paused ? 1 : 0, eventId, organizerId);
  return { id: event.id, salesPaused: paused };
}

export function checkInTicket(
  code: string,
  eventId: string,
  organizerId: string,
  meta?: {
    method?: "list" | "manual" | "camera" | "device";
    operatorId?: string | null;
    deviceId?: string | null;
    deviceName?: string | null;
  },
): CheckInResult {
  const db = getDb();
  const event = db.prepare("SELECT id FROM events WHERE id = ? AND organizer_id = ?").get(eventId, organizerId);
  if (!event) return { status: "invalid", message: "Event not found." };

  const normalized = code.trim().toUpperCase().replace(/^ENTRY:/, "").replace(/\s+/g, "");
  if (!normalized) return { status: "invalid", message: "Enter a ticket code." };

  const row = db.prepare(`
    SELECT t.id, t.attendee_name AS name, o.buyer_email AS email, tr.name AS tier_name, tr.price_cents,
           t.code, o.reference AS order_reference, t.checked_in_at, t.status AS ticket_status, e.title AS event_title
    FROM tickets t
    JOIN tiers tr ON tr.id = t.tier_id
    JOIN orders o ON o.id = t.order_id
    JOIN events e ON e.id = t.event_id
    WHERE t.event_id = ? AND t.code = ?
  `).get(eventId, normalized) as unknown as (AttendeeRow & { ticket_status?: string }) | undefined;

  if (!row) {
    return { status: "invalid", message: "No matching ticket for this event. Check the code and try again." };
  }
  const ticket = { ...mapAttendee(row), eventTitle: row.event_title ?? "" };
  if (row.ticket_status === "refunded") {
    return { status: "invalid", message: "This ticket has been refunded." };
  }
  if (row.checked_in_at) return { status: "already", ticket };

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE tickets SET checked_in_at = ?, checked_in_by = ?, checkin_method = ?, checkin_device_id = ?, checkin_device_name = ?
    WHERE id = ? AND checked_in_at IS NULL
  `).run(
    now, meta?.operatorId ?? null, meta?.method ?? "manual", meta?.deviceId ?? null, meta?.deviceName ?? null, row.id,
  );
  ticket.checkedInAt = now;
  return { status: "ok", ticket };
}

/* -------------------------------------------------------------------------- */
/*  Audit log                                                                 */
/* -------------------------------------------------------------------------- */

export function logAudit(params: {
  actorId?: string | null;
  actorName?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: string;
  ip?: string;
}): void {
  const db = getDb();
  db.prepare(
    "INSERT INTO audit_log (id, actor_id, actor_name, action, target_type, target_id, details, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    newId("aud"),
    params.actorId ?? null,
    params.actorName ?? "",
    params.action,
    params.targetType ?? "",
    params.targetId ?? "",
    params.details ?? "",
    params.ip ?? "",
    new Date().toISOString(),
  );
}

export type AuditLogEntry = {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ip: string;
  createdAt: string;
};

export type AuditLogPage = {
  entries: AuditLogEntry[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
};

export function getAuditLog(
  options: number | { limit?: number; offset?: number } = 100,
): AuditLogPage {
  const db = getDb();
  const limit = Math.max(1, Math.min(500, typeof options === "number" ? options : (options.limit ?? 100)));
  const offset = Math.max(0, typeof options === "number" ? 0 : (options.offset ?? 0));
  const total = (db.prepare("SELECT COUNT(*) AS c FROM audit_log").get() as { c: number }).c;
  const rows = db
    .prepare("SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ? OFFSET ?")
    .all(limit, offset) as unknown as {
    id: string;
    actor_id: string | null;
    actor_name: string;
    action: string;
    target_type: string;
    target_id: string;
    details: string;
    ip: string;
    created_at: string;
  }[];
  const entries = rows.map((r) => ({
    id: r.id,
    actorId: r.actor_id,
    actorName: r.actor_name,
    action: r.action,
    targetType: r.target_type,
    targetId: r.target_id,
    details: r.details,
    ip: r.ip,
    createdAt: r.created_at,
  }));
  return { entries, total, limit, offset, hasMore: offset + entries.length < total };
}

/* -------------------------------------------------------------------------- */
/*  Ticket transfer                                                           */
/* -------------------------------------------------------------------------- */

export function transferTicket(ticketId: string, userId: string, toEmail: string, toName: string): { ok: boolean; code: string } | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT t.id, t.code, t.attendee_name, o.user_id
    FROM tickets t JOIN orders o ON o.id = t.order_id
    WHERE t.id = ? AND o.user_id = ?
  `).get(ticketId, userId) as { id: string; code: string; attendee_name: string; user_id: string } | undefined;
  if (!row) return null;
  db.prepare("UPDATE tickets SET attendee_name = ? WHERE id = ?").run(toName || row.attendee_name, ticketId);
  return { ok: true, code: row.code };
}

/* -------------------------------------------------------------------------- */
/*  Delivery log                                                              */
/* -------------------------------------------------------------------------- */

export function logDelivery(params: { channel: "email" | "sms"; recipient: string; subject?: string; status: "sent" | "failed" | "skipped"; error?: string }): string {
  const db = getDb();
  const id = newId("del");
  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO delivery_log (id, channel, recipient, subject, status, error, attempts, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)",
  ).run(id, params.channel, params.recipient, params.subject ?? "", params.status, params.error ?? "", now, now);
  return id;
}

export function updateDelivery(id: string, status: "sent" | "failed" | "skipped", error?: string) {
  const db = getDb();
  db.prepare("UPDATE delivery_log SET status = ?, error = ?, attempts = attempts + 1, updated_at = ? WHERE id = ?").run(status, error ?? "", new Date().toISOString(), id);
}

export function getDeliveryLog(limit = 200) {
  const db = getDb();
  return db.prepare("SELECT * FROM delivery_log ORDER BY created_at DESC LIMIT ?").all(limit) as unknown as {
    id: string; channel: string; recipient: string; subject: string; status: string; error: string; attempts: number; created_at: string; updated_at: string;
  }[];
}

/* -------------------------------------------------------------------------- */
/*  Fraud flags                                                               */
/* -------------------------------------------------------------------------- */

export function flagFraud(params: { userId?: string | null; email?: string; ip?: string; reason: string; severity?: "low" | "medium" | "high" }) {
  const db = getDb();
  db.prepare(
    "INSERT INTO fraud_flags (id, user_id, email, ip, reason, severity, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(newId("frd"), params.userId ?? null, params.email ?? "", params.ip ?? "", params.reason, params.severity ?? "medium", new Date().toISOString());
}

export function getFraudFlags(limit = 200) {
  const db = getDb();
  return db.prepare("SELECT * FROM fraud_flags ORDER BY created_at DESC LIMIT ?").all(limit) as unknown as {
    id: string; user_id: string | null; email: string; ip: string; reason: string; severity: string; created_at: string;
  }[];
}

/* -------------------------------------------------------------------------- */
/*  Event series (recurring)                                                  */
/* -------------------------------------------------------------------------- */

export function createEventSeries(organizerId: string, title: string, rrule: string): string {
  const db = getDb();
  const id = newId("ser");
  db.prepare("INSERT INTO event_series (id, organizer_id, title, rrule, created_at) VALUES (?, ?, ?, ?, ?)").run(id, organizerId, title, rrule, new Date().toISOString());
  return id;
}

export function getEventSeries(organizerId: string) {
  const db = getDb();
  return db.prepare("SELECT * FROM event_series WHERE organizer_id = ? ORDER BY created_at DESC").all(organizerId) as unknown as { id: string; organizer_id: string; title: string; rrule: string; created_at: string }[];
}

/* -------------------------------------------------------------------------- */
/*  Delivery retry queue                                                      */
/* -------------------------------------------------------------------------- */

export async function processDeliveryQueue(limit = 20) {
  const db = getDb();
  const now = new Date().toISOString();
  const rows = db.prepare(
    "SELECT * FROM delivery_queue WHERE status = 'pending' AND next_retry_at <= ? ORDER BY created_at ASC LIMIT ?",
  ).all(now, limit) as unknown as {
    id: string; channel: string; recipient: string; subject: string; payload: string; attempts: number;
  }[];
  let sent = 0;
  for (const row of rows) {
    try {
      const { emailConfigured } = await import("@/lib/email");
      if (row.channel === "email" && !emailConfigured()) {
        // Keep skipped deliveries pending; do not mark failed or back off.
        continue;
      }
      db.prepare("UPDATE delivery_queue SET attempts = attempts + 1, updated_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
      let deliveryOk = true;
      try {
        const { sendEmail } = await import("@/lib/email");
        const payload = JSON.parse(row.payload || "{}");
        const result = await sendEmail({ to: row.recipient, subject: row.subject, html: `<p>${JSON.stringify(payload)}</p>` });
        const r = result as { ok?: boolean; skipped?: boolean };
        deliveryOk = r.skipped ? false : r.ok !== false;
      } catch {
        deliveryOk = false;
      }
      if (deliveryOk) {
        db.prepare("UPDATE delivery_queue SET status = 'sent', updated_at = ? WHERE id = ?").run(new Date().toISOString(), row.id);
        sent += 1;
      } else {
        throw new Error("delivery failed");
      }
    } catch (error) {
      const attempts = row.attempts + 1;
      const backoffMinutes = Math.min(60, Math.pow(2, attempts));
      const next = new Date(Date.now() + backoffMinutes * 60_000).toISOString();
      db.prepare("UPDATE delivery_queue SET status = ?, last_error = ?, next_retry_at = ?, updated_at = ? WHERE id = ?").run(
        attempts >= 5 ? "failed" : "pending",
        String(error),
        next,
        new Date().toISOString(),
        row.id,
      );
    }
  }
  return { processed: sent, sent, skipped: rows.length - sent };
}

/* -------------------------------------------------------------------------- */
/*  Organizer teams and roles                                                 */
/* -------------------------------------------------------------------------- */

export function addOrganizerMember(organizerId: string, userEmail: string, role: string) {
  const db = getDb();
  const user = db.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE").get(userEmail) as { id: string } | undefined;
  if (!user) throw new AppError("User not found.", 404);
  const id = newId("om");
  db.prepare("INSERT OR IGNORE INTO organizer_members (id, organizer_id, user_id, role, created_at) VALUES (?, ?, ?, ?, ?)").run(
    id, organizerId, user.id, role, new Date().toISOString(),
  );
  return { id, userId: user.id, role };
}

export function listOrganizerMembers(organizerId: string) {
  const db = getDb();
  return db.prepare(
    "SELECT om.id, om.user_id, om.role, om.created_at, u.name, u.email FROM organizer_members om JOIN users u ON u.id = om.user_id WHERE om.organizer_id = ? ORDER BY om.created_at DESC",
  ).all(organizerId) as unknown as { id: string; user_id: string; role: string; created_at: string; name: string; email: string }[];
}

export function removeOrganizerMember(organizerId: string, memberId: string) {
  const db = getDb();
  db.prepare("DELETE FROM organizer_members WHERE organizer_id = ? AND id = ?").run(organizerId, memberId);
}

/* -------------------------------------------------------------------------- */
/*  Ticket transfer and resale                                                */
/* -------------------------------------------------------------------------- */

export function requestTicketTransfer(ticketId: string, fromUserId: string, toEmail: string) {
  const db = getDb();
  const ticket = db.prepare("SELECT id, attendee_name FROM tickets WHERE id = ?").get(ticketId) as { id: string } | undefined;
  if (!ticket) throw new AppError("Ticket not found.", 404);
  const id = newId("tr");
  const token = newId("tt");
  db.prepare("INSERT INTO ticket_transfers (id, ticket_id, from_user_id, to_email, token, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)").run(
    id, ticketId, fromUserId, toEmail, token, new Date().toISOString(),
  );
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const link = `${baseUrl}/tickets/transfer/accept?token=${token}`;
  import("@/lib/email").then(({ sendEmail }) => {
    void sendEmail({ to: toEmail, subject: "Ticket transfer request", html: `<p>Accept transfer: <a href="${link}">${link}</a></p>` });
  }).catch(() => {});
  return { id, status: "pending", token };
}

export function acceptTicketTransfer(token: string, acceptorEmail: string) {
  const db = getDb();
  const tr = db.prepare("SELECT id, ticket_id, to_email, status FROM ticket_transfers WHERE token = ?").get(token) as { id: string; ticket_id: string; to_email: string; status: string } | undefined;
  if (!tr) throw new AppError("Transfer not found.", 404);
  if (tr.status !== "pending") throw new AppError("Transfer already processed.", 409);
  if (tr.to_email.toLowerCase() !== acceptorEmail.toLowerCase()) throw new AppError("Email mismatch.", 403);
  // Ensure user exists
  let user = db.prepare("SELECT id, name FROM users WHERE email = ? COLLATE NOCASE").get(acceptorEmail) as { id: string; name: string } | undefined;
  if (!user) {
    const id = newId("u");
    db.prepare("INSERT INTO users (id, name, email, password_hash, bio, role, created_at) VALUES (?, ?, ?, '', '', 'user', ?)").run(id, acceptorEmail.split("@")[0], acceptorEmail, new Date().toISOString());
    user = { id, name: acceptorEmail.split("@")[0] };
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE tickets SET attendee_name = ? WHERE id = ?").run(user.name, tr.ticket_id);
    db.prepare("UPDATE orders SET user_id = ? WHERE id = (SELECT order_id FROM tickets WHERE id = ?)").run(user.id, tr.ticket_id);
    db.prepare("UPDATE ticket_transfers SET status = 'accepted', accepted_at = ? WHERE id = ?").run(new Date().toISOString(), tr.id);
    db.exec("COMMIT");
    return { ok: true };
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch {}
    throw e;
  }
}

export function listResaleListings() {
  const db = getDb();
  return db.prepare(
    "SELECT rl.id, rl.ticket_id, rl.price_cents, rl.status, rl.created_at, t.code, e.title FROM resale_listings rl JOIN tickets t ON t.id = rl.ticket_id JOIN events e ON e.id = t.event_id WHERE rl.status = 'open' ORDER BY rl.created_at DESC",
  ).all() as unknown as { id: string; ticket_id: string; price_cents: number; status: string; created_at: string; code: string; title: string }[];
}

export function createResaleListing(ticketId: string, sellerId: string, priceCents: number) {
  const db = getDb();
  const ticket = db.prepare("SELECT t.id, tier.price_cents AS original_price, e.resale_cap_percent FROM tickets t JOIN tiers tier ON tier.id = t.tier_id JOIN events e ON e.id = t.event_id WHERE t.id = ?").get(ticketId) as { id: string; original_price: number; resale_cap_percent: number } | undefined;
  if (!ticket) throw new AppError("Ticket not found.", 404);
  const cap = Math.round(ticket.original_price * ((ticket.resale_cap_percent ?? 110) / 100));
  if (priceCents > cap) throw new AppError(`Resale price exceeds cap of ${cap} cents.`, 400);
  const id = newId("rl");
  db.prepare("INSERT INTO resale_listings (id, ticket_id, seller_id, price_cents, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").run(
    id, ticketId, sellerId, priceCents, new Date().toISOString(),
  );
  db.prepare("UPDATE tickets SET resale_status = 'listed' WHERE id = ?").run(ticketId);
  return { id, status: "open" };
}

/* -------------------------------------------------------------------------- */
/*  Referrals                                                                 */
/* -------------------------------------------------------------------------- */

export function createReferral(ownerUserId: string, discountCents: number, commissionCents: number) {
  const db = getDb();
  const code = `REF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const id = newId("ref");
  db.prepare("INSERT INTO referrals (id, code, owner_user_id, discount_cents, commission_cents, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    id, code, ownerUserId, discountCents, commissionCents, new Date().toISOString(),
  );
  return { id, code };
}

export function getReferral(code: string) {
  const db = getDb();
  return db.prepare("SELECT * FROM referrals WHERE code = ? COLLATE NOCASE").get(code) as unknown as {
    id: string; code: string; owner_user_id: string; discount_cents: number; commission_cents: number; uses: number;
  } | undefined;
}

/* -------------------------------------------------------------------------- */
/*  Reviews                                                                   */
/* -------------------------------------------------------------------------- */

export function addReview(eventId: string, userId: string, rating: number, comment: string) {
  const db = getDb();
  const id = newId("rev");
  db.prepare("INSERT OR REPLACE INTO reviews (id, event_id, user_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    id, eventId, userId, rating, comment, new Date().toISOString(),
  );
  return { id };
}

export function listReviews(eventId: string) {
  const db = getDb();
  return db.prepare(
    "SELECT r.id, r.rating, r.comment, r.created_at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.event_id = ? ORDER BY r.created_at DESC",
  ).all(eventId) as unknown as { id: string; rating: number; comment: string; created_at: string; name: string }[];
}

/* -------------------------------------------------------------------------- */
/*  Backup log                                                                */
/* -------------------------------------------------------------------------- */

export function logBackup(status: string, path: string, error = "") {
  const db = getDb();
  db.prepare("INSERT INTO backup_log (id, status, path, error, created_at) VALUES (?, ?, ?, ?, ?)").run(
    newId("bak"), status, path, error, new Date().toISOString(),
  );
}

/* -------------------------------------------------------------------------- */
/*  Resale purchase                                                          */
/* -------------------------------------------------------------------------- */


export function initiateResalePurchase(
  listingId: string,
  buyerId: string,
  buyerName: string,
  buyerEmail: string,
  expectedPriceCents?: number,
) {
  const db = getDb();
  if (!listingId) throw new AppError("Listing id is required.", 400);
  if (!buyerId || !buyerName || !buyerEmail) throw new AppError("Buyer details are required.", 400);
  const listing = db.prepare(
    "SELECT id, ticket_id, seller_id, price_cents, status FROM resale_listings WHERE id = ?",
  ).get(listingId) as { id: string; ticket_id: string; seller_id: string; price_cents: number; status: string } | undefined;
  if (!listing) throw new AppError("Listing not found.", 404);
  if (listing.status !== "open") throw new AppError("Listing is not available.", 409);
  if (listing.seller_id === buyerId) throw new AppError("You cannot buy your own listing.", 409);
  if (expectedPriceCents != null && expectedPriceCents !== listing.price_cents) {
    throw new AppError("Price has changed. Please refresh.", 409);
  }

  const platformFeeCents = Math.round(listing.price_cents * 0.05);
  const orderId = newId("ord");
  const reference = `RESALE-${newId("rs").slice(0, 6)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO orders (id, user_id, event_id, reference, paystack_reference, subtotal_cents, fee_cents, total_cents, status, payment_status, buyer_name, buyer_email, created_at, payment_provider, currency, resale_listing_id) VALUES (?, ?, (SELECT event_id FROM tickets WHERE id = ?), ?, ?, ?, ?, ?, 'pending_payment', 'pending', ?, ?, ?, 'paystack', 'KES', ?)",
  ).run(orderId, buyerId, listing.ticket_id, reference, reference, listing.price_cents, platformFeeCents, listing.price_cents, buyerName, buyerEmail, createdAt, listingId);

  return { orderId, reference, ticketId: listing.ticket_id, priceCents: listing.price_cents };
}

export function finalizeResalePurchase(reference: string) {
  const db = getDb();
  const order = db.prepare("SELECT id, resale_listing_id, payment_status, buyer_name, buyer_email, user_id FROM orders WHERE paystack_reference = ? OR reference = ?").get(reference, reference) as
    | { id: string; resale_listing_id: string | null; payment_status: string; buyer_name: string; buyer_email: string; user_id: string }
    | undefined;
  if (!order || !order.resale_listing_id) return { ok: false, reason: "not resale" };
  if (order.payment_status === "paid") return { ok: true, already: true };

  const listingId = order.resale_listing_id;
  const listing = db.prepare("SELECT id, ticket_id, seller_id, price_cents, status FROM resale_listings WHERE id = ?").get(listingId) as
    | { id: string; ticket_id: string; seller_id: string; price_cents: number; status: string }
    | undefined;
  if (!listing || listing.status !== "open") return { ok: false, reason: "listing unavailable" };

  const platformFeeCents = Math.round(listing.price_cents * 0.05);
  const sellerPayoutCents = listing.price_cents - platformFeeCents;

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE orders SET payment_status = 'paid', status = 'paid' WHERE id = ?").run(order.id);
    db.prepare("UPDATE tickets SET order_id = ?, attendee_name = ?, resale_status = 'sold' WHERE id = ?").run(order.id, order.buyer_name, listing.ticket_id);
    db.prepare("UPDATE resale_listings SET status = 'sold' WHERE id = ?").run(listingId);
    db.prepare("INSERT INTO payouts (id, seller_id, amount_cents, status, reference, created_at) VALUES (?, ?, ?, 'pending', ?, ?)").run(
      newId("pay"), listing.seller_id, sellerPayoutCents, reference, new Date().toISOString(),
    );
    db.exec("COMMIT");
    return { ok: true };
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch {}
    throw error;
  }
}

// Backwards-compatible alias
export function purchaseResaleListing(
  listingId: string,
  buyerId: string,
  buyerName: string,
  buyerEmail: string,
  expectedPriceCents?: number,
) {
  return initiateResalePurchase(listingId, buyerId, buyerName, buyerEmail, expectedPriceCents);
}

export async function processPayouts(limit = 20) {
  const db = getDb();
  const rows = db.prepare("SELECT p.id, u.kyc_status FROM payouts p JOIN users u ON u.id = p.seller_id WHERE p.status = 'pending' LIMIT ?").all(limit) as { id: string; kyc_status: string }[];
  let processed = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.kyc_status !== "approved") { skipped += 1; continue; }
    const providerUrl = process.env.PAYOUT_PROVIDER_URL;
    if (providerUrl) {
      try {
        const res = await fetch(providerUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ payoutId: row.id }) });
        if (!res.ok) { skipped += 1; continue; }
      } catch {
        skipped += 1; continue;
      }
    }
    db.prepare("UPDATE payouts SET status = 'paid' WHERE id = ?").run(row.id);
    processed += 1;
  }
  return { processed, skipped };
}

export function getFraudScore(email: string): number {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) AS c FROM fraud_flags WHERE created_at > datetime('now','-24 hours') AND (user_id IN (SELECT id FROM users WHERE email = ?) OR reason LIKE ?)").get(email, `%${email}%`) as { c: number };
  return row.c;
}

export function joinWaitlist(eventId: string, tierId: string, userId: string, email: string) {
  const db = getDb();
  const id = newId("wl");
  db.prepare("INSERT INTO waitlist (id, event_id, tier_id, user_id, name, email, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?)").run(
    id, eventId, tierId, userId, email.split("@")[0], email, new Date().toISOString(),
  );
  return { id, status: "waiting" };
}

export function processWaitlist(limit = 20) {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM waitlist WHERE status = 'waiting' ORDER BY created_at ASC LIMIT ?").all(limit) as unknown as {
    id: string; event_id: string; tier_id: string; user_id: string; email: string;
  }[];
  let offered = 0;
  for (const row of rows) {
    const tier = db.prepare("SELECT quantity, sold, bundle_size, comp_sold, price_cents, name FROM tiers WHERE id = ?").get(row.tier_id) as
      | { quantity: number; sold: number; bundle_size: number; comp_sold: number; price_cents: number; name: string }
      | undefined;
    if (!tier) continue;
    const bundleSize = tier.bundle_size ?? 1;
    const capacity = tier.quantity * bundleSize;
    const remaining = Math.max(0, Math.floor((capacity - tier.sold - (tier.comp_sold ?? 0)) / bundleSize));
    if (remaining <= 0) continue;
    // Create pending order and payment link
    const orderId = newId("ord");
    const reference = `WL-${newId("wl").slice(0, 6)}`;
    const createdAt = new Date().toISOString();
    db.prepare("INSERT INTO orders (id, user_id, event_id, reference, subtotal_cents, fee_cents, total_cents, status, payment_status, buyer_name, buyer_email, created_at, payment_provider, currency) VALUES (?, ?, ?, ?, ?, 0, ?, 'pending_payment', 'pending', ?, ?, ?, 'paystack', 'KES')").run(
      orderId, row.user_id, row.event_id, reference, tier.price_cents, tier.price_cents, row.email.split("@")[0], row.email, createdAt,
    );
    db.prepare("UPDATE waitlist SET status = 'offered' WHERE id = ?").run(row.id);
    offered += 1;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    import("@/lib/email").then(({ sendEmail }) => {
      void sendEmail({ to: row.email, subject: "Ticket available", html: `<p>A ticket is available. Pay here: ${baseUrl}/checkout/success?reference=${reference}</p>` });
    }).catch(() => {});
  }
  return { offered };
}
