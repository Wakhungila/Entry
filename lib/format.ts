export const CATEGORIES = [
  "Music",
  "Food & Drink",
  "Talks",
  "Arts & Culture",
  "Wellness",
  "Film",
] as const;

export const SERVICE_FEE_RATE = 0.05;
export const MAX_TICKETS_PER_ORDER = 8;

export const COVER_PRESETS = [
  { url: "/images/afterglow.jpg", label: "Night out" },
  { url: "/images/gilded-room.jpg", label: "Gallery" },
  { url: "/images/sunday-service.jpg", label: "Vinyl" },
  { url: "/images/deep-rest.jpg", label: "Calm" },
  { url: "/images/long-table.jpg", label: "Dinner" },
  { url: "/images/field-notes.jpg", label: "Conference" },
  { url: "/images/celluloid.jpg", label: "Cinema" },
  { url: "/images/grain-glass.jpg", label: "Wine" },
  { url: "/images/first-light.jpg", label: "Morning" },
  { url: "/images/paper-cuts.jpg", label: "Art" },
  { url: "/images/preset-gallery.jpg", label: "Opening" },
  { url: "/images/preset-party.jpg", label: "Party" },
] as const;

export const ACCENT_PRESETS = [
  "#FF5A1F",
  "#D9A441",
  "#8C2F39",
  "#3D6B5C",
  "#2F6FED",
  "#8B7BC7",
  "#E0A458",
  "#B4442F",
] as const;

export function money(cents: number, currency: string = "KES"): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function feeFor(subtotalCents: number): number {
  return Math.round(subtotalCents * SERVICE_FEE_RATE);
}

export function formatShortDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  }).format(new Date(iso));
}

export function formatFullDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

export function formatDateParts(iso: string, timeZone: string): { month: string; day: string } {
  const date = new Date(iso);
  return {
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone }).format(date).toUpperCase(),
    day: new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone }).format(date),
  };
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

export function formatTimeRange(startIso: string, endIso: string, timeZone: string): string {
  return `${formatTime(startIso, timeZone)} – ${formatTime(endIso, timeZone)}`;
}

export function formatDateTimeShort(iso: string, timeZone: string): string {
  return `${formatShortDate(iso, timeZone)} · ${formatTime(iso, timeZone)}`;
}

export function formatCountdown(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  const days = Math.ceil(diff / 86_400_000);
  if (days <= 0) return "Happening now";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  const weeks = Math.round(days / 7);
  return `In ${weeks} weeks`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function cityLine(city: string, state: string): string {
  return state ? `${city}, ${state}` : city;
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}
