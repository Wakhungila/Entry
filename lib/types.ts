export type UserRole = "user" | "organizer" | "admin";

export type User = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

export type CheckInMethod = "list" | "manual" | "camera" | "device" | "seed";

export type ScannerDevice = {
  id: string;
  eventId: string;
  name: string;
  location: string;
  token: string;
  status: "active" | "revoked";
  createdAt: string;
  lastSeenAt: string | null;
  lastCheckinAt: string | null;
  checkins: number;
};

export type OrganizerProfile = {
  accountName: string;
  accountEmail: string;
  role: UserRole;
  orgName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  bio: string;
};

export type AccessKind = "ip" | "email" | "user" | "bot";

export type AccessRule = {
  id: string;
  kind: AccessKind;
  value: string;
  label: string;
  reason: string;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
};

export type AccessHit = {
  id: string;
  kind: AccessKind;
  value: string;
  path: string;
  method: string;
  ip: string;
  userAgent: string;
  createdAt: string;
};

export type AdminOverview = {
  totals: {
    grossCents: number;
    feesCents: number;
    orderCount: number;
    ticketCount: number;
    checkedInCount: number;
    eventCount: number;
    liveEvents: number;
    draftEvents: number;
    accountCount: number;
    organizerCount: number;
    ruleCount: number;
    hitCount: number;
    hitCount24h: number;
  };
  recentOrders: AdminOrder[];
  topEvents: AdminEvent[];
  currentIp: string;
};

export type AdminEvent = {
  id: string;
  slug: string;
  title: string;
  category: string;
  coverUrl: string;
  accent: string;
  status: string;
  salesPaused: boolean;
  featured: boolean;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venue: string;
  city: string;
  state: string;
  organizerId: string;
  organizerName: string;
  organizerEmail: string;
  capacity: number;
  sold: number;
  grossCents: number;
  orderCount: number;
  checkedIn: number;
  createdAt: string;
  isPast: boolean;
};

export type AdminTicket = {
  id: string;
  code: string;
  attendeeName: string;
  tierName: string;
  priceCents: number;
  checkedInAt: string | null;
  checkinMethod: CheckInMethod;
  checkinBy: string;
};

export type AdminOrder = {
  id: string;
  reference: string;
  createdAt: string;
  buyerName: string;
  buyerEmail: string;
  userId: string | null;
  status: string;
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  eventId: string;
  eventTitle: string;
  eventStartsAt: string;
  eventTimezone: string;
  organizerName: string;
  tickets: AdminTicket[];
};

export type AdminCheckin = {
  ticketId: string;
  code: string;
  attendeeName: string;
  buyerEmail: string;
  tierName: string;
  orderReference: string;
  checkedInAt: string;
  method: CheckInMethod;
  operatorName: string;
  deviceLocation: string;
  eventId: string;
  eventTitle: string;
  eventStartsAt: string;
  eventTimezone: string;
  organizerName: string;
};

export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  orgName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  bio: string;
  eventCount: number;
  ticketCount: number;
  grossCents: number;
  checkedIn: number;
  orderCount: number;
  spentCents: number;
  blockId: string | null;
  blockReason: string | null;
};

export type AdminAccounts = {
  accounts: AdminAccount[];
  adminCount: number;
};

export type TicketTier = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  quantity: number;
  sold: number;
  compSold: number;
  remaining: number;
  sortOrder: number;
  bundleSize: number;
};

export type EventSummary = {
  id: string;
  slug: string;
  title: string;
  category: string;
  tagline: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  venue: string;
  address: string;
  city: string;
  state: string;
  coverUrl: string;
  accent: string;
  status: string;
  featured: boolean;
  seriesId?: string | null;
  organizerName: string;
  minPriceCents: number;
  capacity: number;
  sold: number;
  remaining: number;
  soldOut: boolean;
};

export type EventDetail = EventSummary & {
  description: string;
  address: string;
  doorsAt: string | null;
  lineup: string[];
  organizerId: string;
  organizerBio: string;
  salesPaused: boolean;
  tiers: TicketTier[];
  isPast: boolean;
  ended: boolean;
};

export type EventInputTier = {
  id?: string;
  name: string;
  description: string;
  priceCents: number;
  quantity: number;
  bundleSize?: number;
};

export type EventInput = {
  title: string;
  category: string;
  tagline: string;
  description: string;
  startsAt: string;
  endsAt: string;
  doorsAt?: string | null;
  timezone?: string;
  venue: string;
  address: string;
  city: string;
  state: string;
  coverUrl: string;
  accent: string;
  lineup: string[];
  status: "draft" | "published";
  seriesId?: string | null;
  tiers: EventInputTier[];
};

export type CheckoutItem = {
  tierId: string;
  quantity: number;
};

export type OrderTicket = {
  id: string;
  code: string;
  attendeeName: string;
  tierName: string;
  checkedInAt: string | null;
};

export type OrderConfirmation = {
  orderId: string;
  reference: string;
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  tickets: OrderTicket[];
};

export type WalletTicket = OrderTicket & {
  priceCents: number;
};

export type WalletOrder = {
  id: string;
  reference: string;
  createdAt: string;
  totalCents: number;
  event: EventSummary;
  tickets: WalletTicket[];
};

export type Attendee = {
  id: string;
  name: string;
  email: string;
  tierName: string;
  priceCents: number;
  code: string;
  orderReference: string;
  checkedInAt: string | null;
};

export type TierStat = {
  id: string;
  name: string;
  priceCents: number;
  quantity: number;
  sold: number;
  grossCents: number;
};

export type OrganizerEvent = EventSummary & {
  grossCents: number;
  checkedIn: number;
  isPast: boolean;
};

export type CheckInResult =
  | {
      status: "ok" | "already";
      ticket: Attendee & { eventTitle: string };
    }
  | { status: "invalid"; message: string };
