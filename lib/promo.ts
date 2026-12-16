import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";

export function validatePromoCode(code: string, eventId: string): { discountCents: (subtotal: number) => number; code: string } | null {
  const db = getDb();
  const row = db.prepare(
    "SELECT * FROM promo_codes WHERE code = ? COLLATE NOCASE",
  ).get(code.trim()) as
    | { id: string; code: string; discount_type: string; discount_value: number; max_uses: number | null; uses: number; expires_at: string | null; event_id: string | null }
    | undefined;
  if (!row) return null;
  if (row.event_id && row.event_id !== eventId) return null;
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return null;
  if (row.max_uses !== null && row.uses >= row.max_uses) return null;
  const codeUpper = row.code;
  if (row.discount_type === "percent") {
    return { code: codeUpper, discountCents: (subtotal) => Math.round((subtotal * row.discount_value) / 100) };
  }
  if (row.discount_type === "fixed") {
    return { code: codeUpper, discountCents: () => row.discount_value };
  }
  return null;
}

export function incrementPromoUse(code: string) {
  getDb().prepare("UPDATE promo_codes SET uses = uses + 1 WHERE code = ? COLLATE NOCASE").run(code);
}
