import { getDb } from "@/lib/db";

const memoryBuckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const cutoff = now - windowMs;
  try {
    const db = getDb();
    // Clean old entries for this key.
    db.prepare("DELETE FROM rate_limits WHERE key = ? AND ts <= ?").run(key, cutoff);
    const row = db.prepare("SELECT COUNT(*) AS c FROM rate_limits WHERE key = ? AND ts > ?").get(key, cutoff) as { c: number };
    if (row.c >= limit) return false;
    db.prepare("INSERT INTO rate_limits (key, ts) VALUES (?, ?)").run(key, now);
    return true;
  } catch {
    // Fallback to in-memory if DB unavailable.
    const hits = (memoryBuckets.get(key) ?? []).filter((t) => t > cutoff);
    if (hits.length >= limit) {
      memoryBuckets.set(key, hits);
      return false;
    }
    hits.push(now);
    memoryBuckets.set(key, hits);
    return true;
  }
}

export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
