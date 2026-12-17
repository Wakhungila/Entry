import { ACCENT_PRESETS, CATEGORIES, COVER_PRESETS, MAX_TICKETS_PER_ORDER } from "@/lib/format";
import type { CheckoutItem, EventInput, EventInputTier } from "@/lib/types";

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function validTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function validateEventInput(raw: unknown): ValidationResult<EventInput> {
  if (!isRecord(raw)) return { ok: false, error: "Event details are missing." };

  const title = text(raw.title);
  if (title.length < 3 || title.length > 80) {
    return { ok: false, error: "Title must be between 3 and 80 characters." };
  }

  const category = text(raw.category);
  if (!(CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, error: "Choose a valid category." };
  }

  const tagline = text(raw.tagline);
  if (tagline.length < 10 || tagline.length > 160) {
    return { ok: false, error: "Tagline must be between 10 and 160 characters." };
  }

  const description = text(raw.description);
  if (description.length < 30 || description.length > 5000) {
    return { ok: false, error: "Description must be between 30 and 5,000 characters." };
  }

  const startsAt = text(raw.startsAt);
  const endsAt = text(raw.endsAt);
  const startDate = new Date(startsAt);
  const endDate = new Date(endsAt);
  if (!startsAt || Number.isNaN(startDate.getTime())) {
    return { ok: false, error: "Choose a valid start date and time." };
  }
  if (!endsAt || Number.isNaN(endDate.getTime())) {
    return { ok: false, error: "Choose a valid end date and time." };
  }
  if (endDate.getTime() <= startDate.getTime()) {
    return { ok: false, error: "The event must end after it starts." };
  }

  const timezone = text(raw.timezone) || "America/New_York";
  if (!validTimeZone(timezone)) {
    return { ok: false, error: "The time zone is not valid." };
  }

  let doorsAt: string | null = null;
  const rawDoors = text(raw.doorsAt);
  if (rawDoors) {
    const parsed = new Date(rawDoors);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, error: "Doors time is not valid." };
    }
    if (parsed.getTime() > startDate.getTime()) {
      return { ok: false, error: "Doors must open before the event starts." };
    }
    doorsAt = parsed.toISOString();
  }

  const venue = text(raw.venue);
  if (venue.length < 2 || venue.length > 80) {
    return { ok: false, error: "Venue name must be between 2 and 80 characters." };
  }
  const address = text(raw.address);
  if (address.length < 3 || address.length > 140) {
    return { ok: false, error: "Enter a street address." };
  }
  const city = text(raw.city);
  if (city.length < 2 || city.length > 60) {
    return { ok: false, error: "Enter a city." };
  }
  const state = text(raw.state);
  if (state.length < 2 || state.length > 30) {
    return { ok: false, error: "Enter a state or region." };
  }

  const coverUrl = text(raw.coverUrl);
  const allowedCovers = COVER_PRESETS.map((preset) => preset.url as string);
  if (!allowedCovers.includes(coverUrl)) {
    return { ok: false, error: "Choose a cover image." };
  }

  const accent = text(raw.accent);
  if (!(ACCENT_PRESETS as readonly string[]).includes(accent)) {
    return { ok: false, error: "Choose an accent color." };
  }

  const rawLineup = Array.isArray(raw.lineup) ? raw.lineup : [];
  const lineup = rawLineup
    .map((entry) => text(entry))
    .filter(Boolean)
    .slice(0, 8);
  if (lineup.some((entry) => entry.length > 90)) {
    return { ok: false, error: "Each lineup item must be shorter than 90 characters." };
  }

  const status = raw.status === "published" ? "published" : raw.status === "draft" ? "draft" : null;
  if (!status) return { ok: false, error: "Choose draft or published." };

  let seriesId: string | null = null;
  if (raw.seriesId !== undefined && raw.seriesId !== null && raw.seriesId !== "") {
    if (typeof raw.seriesId !== "string") {
      return { ok: false, error: "Series selection is not valid." };
    }
    seriesId = raw.seriesId.trim() || null;
  }

  const rawTiers = Array.isArray(raw.tiers) ? raw.tiers : [];
  if (rawTiers.length < 1 || rawTiers.length > 8) {
    return { ok: false, error: "Add between 1 and 8 ticket types." };
  }

  const tiers: EventInputTier[] = [];
  for (let index = 0; index < rawTiers.length; index += 1) {
    const item = rawTiers[index];
    if (!isRecord(item)) return { ok: false, error: "Ticket details are incomplete." };
    const name = text(item.name);
    if (name.length < 1 || name.length > 40) {
      return { ok: false, error: `Ticket ${index + 1}: name must be between 1 and 40 characters.` };
    }
    const tierDescription = text(item.description);
    if (tierDescription.length > 160) {
      return { ok: false, error: `Ticket ${index + 1}: description is too long.` };
    }
    const priceCents = item.priceCents;
    if (
      typeof priceCents !== "number" ||
      !Number.isInteger(priceCents) ||
      priceCents < 0 ||
      priceCents > 1_000_000
    ) {
      return { ok: false, error: `Ticket ${index + 1}: enter a price between $0 and $10,000.` };
    }
    const quantity = item.quantity;
    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100_000
    ) {
      return { ok: false, error: `Ticket ${index + 1}: quantity must be between 1 and 100,000.` };
    }
    const bundleSize = item.bundleSize;
    let normalizedBundle = 1;
    if (bundleSize !== undefined) {
      if (
        typeof bundleSize !== "number" ||
        !Number.isInteger(bundleSize) ||
        bundleSize < 1 ||
        bundleSize > 20
      ) {
        return { ok: false, error: `Ticket ${index + 1}: bundle size must be between 1 and 20.` };
      }
      normalizedBundle = bundleSize;
    }
    const tier: EventInputTier = {
      name,
      description: tierDescription,
      priceCents,
      quantity,
      bundleSize: normalizedBundle,
    };
    const id = text(item.id);
    if (id) tier.id = id;
    tiers.push(tier);
  }

  return {
    ok: true,
    data: {
      title,
      category,
      tagline,
      description,
      startsAt: startDate.toISOString(),
      endsAt: endDate.toISOString(),
      doorsAt,
      timezone,
      venue,
      address,
      city,
      state,
      coverUrl,
      accent,
      lineup,
      status,
      seriesId,
      tiers,
    },
  };
}

export function validateCheckoutItems(raw: unknown): ValidationResult<CheckoutItem[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { ok: false, error: "Select at least one ticket." };
  }
  const merged = new Map<string, number>();
  for (const item of raw) {
    if (!isRecord(item)) return { ok: false, error: "Ticket selection is not valid." };
    const tierId = text(item.tierId);
    const quantity = item.quantity;
    if (!tierId) return { ok: false, error: "Ticket selection is not valid." };
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
      return { ok: false, error: "Ticket quantity is not valid." };
    }
    merged.set(tierId, (merged.get(tierId) ?? 0) + quantity);
  }
  let total = 0;
  const items: CheckoutItem[] = [];
  for (const [tierId, quantity] of merged) {
    total += quantity;
    if (total > MAX_TICKETS_PER_ORDER) {
      return { ok: false, error: `You can order up to ${MAX_TICKETS_PER_ORDER} tickets at a time.` };
    }
    items.push({ tierId, quantity });
  }
  return { ok: true, data: items };
}

export function validateEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}
