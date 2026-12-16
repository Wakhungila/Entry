import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { newId } from "@/lib/security";
import { validateEmail } from "@/lib/validate";
import type { AccessHit, AccessKind, AccessRule, User } from "@/lib/types";

const KINDS: AccessKind[] = ["ip", "email", "user", "bot"];

type BlockRow = {
  id: string;
  kind: string;
  value: string;
  label: string;
  reason: string;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
};

function mapRule(row: BlockRow): AccessRule {
  return {
    id: row.id,
    kind: row.kind as AccessKind,
    value: row.value,
    label: row.label,
    reason: row.reason,
    createdBy: row.created_by,
    createdByName: row.created_by_name ?? "Admin",
    createdAt: row.created_at,
  };
}

function selectRules(where: string, ...params: (string | number)[]): AccessRule[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT b.id, b.kind, b.value, b.label, b.reason, b.created_by, b.created_at,
           u.name AS created_by_name
    FROM blocks b LEFT JOIN users u ON u.id = b.created_by
    ${where}
    ORDER BY b.created_at DESC
  `).all(...params) as unknown as BlockRow[];
  return rows.map(mapRule);
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || headers.get("cf-connecting-ip")?.trim() || "127.0.0.1";
}

export function isValidIp(value: string): boolean {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) {
    return value.split(".").every((part) => {
      const number = Number(part);
      return Number.isInteger(number) && number >= 0 && number <= 255 && String(number) === part;
    });
  }
  return value.includes(":") && /^[0-9a-fA-F:.]+$/.test(value) && value.length <= 45;
}

/** Rules that can be checked from request headers alone (proxy layer). */
export function findRequestBlock(ip: string, userAgent: string): AccessRule | null {
  try {
    const rules = selectRules("WHERE b.kind IN ('ip', 'bot')");
    const uaLower = userAgent.toLowerCase();
    for (const rule of rules) {
      if (rule.kind === "ip" && rule.value === ip) return rule;
      if (rule.kind === "bot" && rule.value && uaLower.includes(rule.value.toLowerCase())) return rule;
    }
  } catch {
    // Never block traffic because the rule lookup itself failed.
  }
  return null;
}

/** Rules that stop an account (by user id or email address). */
export function findUserBlock(userId: string, email: string): AccessRule | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT b.id, b.kind, b.value, b.label, b.reason, b.created_by, b.created_at,
           u.name AS created_by_name
    FROM blocks b LEFT JOIN users u ON u.id = b.created_by
    WHERE (b.kind = 'user' AND b.value = ?) OR (b.kind = 'email' AND lower(b.value) = lower(?))
    ORDER BY CASE b.kind WHEN 'user' THEN 0 ELSE 1 END
    LIMIT 1
  `).get(userId, email) as unknown as BlockRow | undefined;
  return row ? mapRule(row) : null;
}

export function findEmailBlock(email: string): AccessRule | null {
  const rules = selectRules("WHERE b.kind = 'email' AND lower(b.value) = lower(?)", email.trim());
  return rules[0] ?? null;
}

export function logBlockHit(rule: AccessRule, path: string, method: string, ip: string, userAgent: string): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO block_hits (id, kind, value, path, method, ip, user_agent, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newId("hit"), rule.kind, rule.value, path.slice(0, 240), method.slice(0, 12), ip.slice(0, 80), userAgent.slice(0, 300), new Date().toISOString());
    // Keep the log small: the newest 500 hits are plenty for the dashboard.
    db.prepare(`
      DELETE FROM block_hits WHERE id NOT IN (SELECT id FROM block_hits ORDER BY created_at DESC LIMIT 500)
    `).run();
  } catch {
    // Logging must never break the response.
  }
}

export function listAccessRules(): AccessRule[] {
  return selectRules("");
}

export function listBlockHits(limit = 60): AccessHit[] {
  const rows = getDb().prepare(`
    SELECT id, kind, value, path, method, ip, user_agent, created_at
    FROM block_hits ORDER BY created_at DESC LIMIT ?
  `).all(limit) as unknown as {
    id: string; kind: string; value: string; path: string; method: string; ip: string; user_agent: string; created_at: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as AccessKind,
    value: row.value,
    path: row.path,
    method: row.method,
    ip: row.ip,
    userAgent: row.user_agent,
    createdAt: row.created_at,
  }));
}

export function createAccessRule(
  raw: { kind?: unknown; value?: unknown; reason?: unknown; label?: unknown },
  actor: User,
  requestHeaders: Headers,
): AccessRule {
  const db = getDb();
  const kind = typeof raw.kind === "string" ? raw.kind.trim() : "";
  if (!KINDS.includes(kind as AccessKind)) throw new AppError("Choose a rule type.", 400);
  const ruleKind = kind as AccessKind;

  let value = typeof raw.value === "string" ? raw.value.trim() : "";
  let label = typeof raw.label === "string" ? raw.label.trim().slice(0, 80) : "";
  const reason = typeof raw.reason === "string" ? raw.reason.trim().slice(0, 200) : "";
  if (!value) throw new AppError("Enter a value to block.", 400);

  const ip = getClientIp(requestHeaders);
  const userAgent = requestHeaders.get("user-agent") ?? "";

  if (ruleKind === "ip") {
    if (!isValidIp(value)) throw new AppError("Enter a valid IPv4 or IPv6 address.", 400);
    if (value === ip) throw new AppError("That is the IP address of your current session. You cannot block yourself.", 400);
  } else if (ruleKind === "email") {
    value = value.toLowerCase();
    if (!validateEmail(value)) throw new AppError("Enter a valid email address.", 400);
    if (value === actor.email.toLowerCase()) {
      throw new AppError("That is your own email address. You cannot block yourself.", 400);
    }
    const admin = db.prepare("SELECT id FROM users WHERE email = ? COLLATE NOCASE AND role = 'admin'").get(value) as unknown as
      | { id: string }
      | undefined;
    if (admin) throw new AppError("Admin accounts cannot be blocked.", 400);
  } else if (ruleKind === "user") {
    const target = db.prepare("SELECT id, name, email, role FROM users WHERE id = ?").get(value) as unknown as
      | { id: string; name: string; email: string; role: string }
      | undefined;
    if (!target) throw new AppError("Account not found.", 404);
    if (target.id === actor.id) throw new AppError("You cannot block your own account.", 400);
    if (target.role === "admin") throw new AppError("Admin accounts cannot be blocked.", 400);
    label = target.name;
  } else {
    if (value.length < 2 || value.length > 80) throw new AppError("A bot signature must be between 2 and 80 characters.", 400);
    if (userAgent.toLowerCase().includes(value.toLowerCase())) {
      throw new AppError("That signature matches your current browser. You would block yourself.", 400);
    }
  }

  const duplicate = db.prepare("SELECT id FROM blocks WHERE kind = ? AND lower(value) = lower(?)").get(ruleKind, value) as unknown as
    | { id: string }
    | undefined;
  if (duplicate) throw new AppError("That rule already exists.", 409);

  const id = newId("blk");
  db.prepare(`
    INSERT INTO blocks (id, kind, value, label, reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, ruleKind, value, label, reason, actor.id, new Date().toISOString());

  return {
    id,
    kind: ruleKind,
    value,
    label,
    reason,
    createdBy: actor.id,
    createdByName: actor.name,
    createdAt: new Date().toISOString(),
  };
}

export function deleteAccessRule(id: string): boolean {
  const result = getDb().prepare("DELETE FROM blocks WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

/** Describes a block in one short line for API errors and the proxy page. */
export function describeBlock(rule: AccessRule): string {
  switch (rule.kind) {
    case "ip":
      return "This network address has been blocked.";
    case "email":
      return "This email address has been blocked.";
    case "user":
      return "This account has been blocked.";
    default:
      return "Automated access from this client has been blocked.";
  }
}
