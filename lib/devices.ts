import { checkInTicket, getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { newId, newScannerToken } from "@/lib/security";
import type { CheckInResult, ScannerDevice } from "@/lib/types";

const MAX_DEVICES_PER_EVENT = 20;

type DeviceRow = {
  id: string;
  event_id: string;
  organizer_id: string;
  name: string;
  location: string;
  token: string;
  status: string;
  created_at: string;
  last_seen_at: string | null;
  last_checkin_at: string | null;
  checkins?: number;
};

function mapDevice(row: DeviceRow): ScannerDevice {
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    location: row.location,
    token: row.token,
    status: row.status === "revoked" ? "revoked" : "active",
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    lastCheckinAt: row.last_checkin_at,
    checkins: Number(row.checkins) || 0,
  };
}

function assertOwnedEvent(eventId: string, organizerId: string): void {
  const event = getDb().prepare("SELECT id FROM events WHERE id = ? AND organizer_id = ?").get(eventId, organizerId);
  if (!event) throw new AppError("Event not found.", 404);
}

function cleanName(value: unknown): string {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 50) throw new AppError("Device name must be between 2 and 50 characters.", 400);
  return name;
}

function cleanLocation(value: unknown): string {
  const location = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (location.length > 80) throw new AppError("Location must be shorter than 80 characters.", 400);
  return location;
}

const DEVICE_SELECT = `
  SELECT d.id, d.event_id, d.organizer_id, d.name, d.location, d.token, d.status, d.created_at,
         d.last_seen_at, d.last_checkin_at,
         (SELECT COUNT(*) FROM tickets t WHERE t.checkin_device_id = d.id AND t.checked_in_at IS NOT NULL) AS checkins
  FROM scanner_devices d
`;

export function getEventDevices(eventId: string, organizerId: string): ScannerDevice[] {
  assertOwnedEvent(eventId, organizerId);
  const rows = getDb().prepare(`
    ${DEVICE_SELECT}
    WHERE d.event_id = ? AND d.organizer_id = ?
    ORDER BY d.created_at ASC, d.rowid ASC
  `).all(eventId, organizerId) as unknown as DeviceRow[];
  return rows.map(mapDevice);
}

function findOwnedDevice(eventId: string, organizerId: string, deviceId: string): DeviceRow {
  const row = getDb().prepare(`
    ${DEVICE_SELECT}
    WHERE d.id = ? AND d.event_id = ? AND d.organizer_id = ?
  `).get(deviceId, eventId, organizerId) as unknown as DeviceRow | undefined;
  if (!row) throw new AppError("Scanner device not found.", 404);
  return row;
}

export function createEventDevice(
  eventId: string,
  organizerId: string,
  input: { name?: unknown; location?: unknown },
): ScannerDevice {
  assertOwnedEvent(eventId, organizerId);
  const db = getDb();
  const name = cleanName(input.name);
  const location = cleanLocation(input.location);
  const count = db.prepare("SELECT COUNT(*) AS count FROM scanner_devices WHERE event_id = ?").get(eventId) as unknown as { count: number };
  if (count.count >= MAX_DEVICES_PER_EVENT) {
    throw new AppError(`An event can have up to ${MAX_DEVICES_PER_EVENT} scanner devices. Remove one first.`, 409);
  }
  const id = newId("dev");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO scanner_devices (id, event_id, organizer_id, name, location, token, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
  `).run(id, eventId, organizerId, name, location, newScannerToken(), now);
  return mapDevice(findOwnedDevice(eventId, organizerId, id));
}

export function updateEventDevice(
  eventId: string,
  organizerId: string,
  deviceId: string,
  input: { name?: unknown; location?: unknown; status?: unknown },
): ScannerDevice {
  assertOwnedEvent(eventId, organizerId);
  const existing = findOwnedDevice(eventId, organizerId, deviceId);
  const db = getDb();
  const name = input.name !== undefined ? cleanName(input.name) : existing.name;
  const location = input.location !== undefined ? cleanLocation(input.location) : existing.location;
  let status = existing.status;
  let revokedAt: string | null = null;
  if (input.status !== undefined) {
    if (input.status !== "active" && input.status !== "revoked") throw new AppError("Choose an active or revoked device.", 400);
    status = input.status;
    revokedAt = status === "revoked" ? new Date().toISOString() : null;
  }
  if (input.status === undefined || status === "active") {
    // Keep the old timestamp when a device that was already active is renamed.
    if (existing.status === "revoked" && status === "active") revokedAt = null;
  }
  db.prepare(`
    UPDATE scanner_devices SET name = ?, location = ?, status = ?, revoked_at = ? WHERE id = ? AND event_id = ? AND organizer_id = ?
  `).run(name, location, status, revokedAt, deviceId, eventId, organizerId);
  return mapDevice(findOwnedDevice(eventId, organizerId, deviceId));
}

export function deleteEventDevice(eventId: string, organizerId: string, deviceId: string): void {
  assertOwnedEvent(eventId, organizerId);
  findOwnedDevice(eventId, organizerId, deviceId);
  // Check-in records keep the device name as a snapshot, so history stays readable.
  getDb().prepare("UPDATE tickets SET checkin_device_id = NULL WHERE checkin_device_id = ?").run(deviceId);
  getDb().prepare("DELETE FROM scanner_devices WHERE id = ? AND event_id = ? AND organizer_id = ?").run(deviceId, eventId, organizerId);
}

/* -------------------------------------------------------------------------- */
/*  Device scanner (token access, no account needed on the device)           */
/* -------------------------------------------------------------------------- */

export type DeviceScanEvent = {
  id: string;
  title: string;
  slug: string;
  venue: string;
  city: string;
  state: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
};

export type DeviceScanContext = {
  device: ScannerDevice;
  event: DeviceScanEvent;
  stats: { sold: number; checkedIn: number };
};

export type DeviceScanLookup =
  | { state: "active"; context: DeviceScanContext }
  | { state: "revoked" }
  | { state: "missing" };

export function getDeviceScanLookup(token: string): DeviceScanLookup {
  const db = getDb();
  const device = db.prepare(`${DEVICE_SELECT} WHERE d.token = ?`).get(token) as unknown as DeviceRow | undefined;
  if (!device) return { state: "missing" };
  if (device.status !== "active") return { state: "revoked" };

  const event = db.prepare(`
    SELECT id, title, slug, venue, city, state, starts_at, ends_at, timezone
    FROM events WHERE id = ? AND organizer_id = ?
  `).get(device.event_id, device.organizer_id) as unknown as
    | { id: string; title: string; slug: string; venue: string; city: string; state: string; starts_at: string; ends_at: string; timezone: string }
    | undefined;
  if (!event) return { state: "missing" };

  const soldRow = db.prepare("SELECT COALESCE(SUM(sold), 0) AS sold FROM tiers WHERE event_id = ?").get(event.id) as unknown as { sold: number };
  const checkedRow = db.prepare(
    "SELECT COUNT(*) AS count FROM tickets WHERE event_id = ? AND checked_in_at IS NOT NULL",
  ).get(event.id) as unknown as { count: number };

  db.prepare("UPDATE scanner_devices SET last_seen_at = ? WHERE id = ?").run(new Date().toISOString(), device.id);

  return {
    state: "active",
    context: {
      device: mapDevice(device),
      event: {
        id: event.id,
        title: event.title,
        slug: event.slug,
        venue: event.venue,
        city: event.city,
        state: event.state,
        startsAt: event.starts_at,
        endsAt: event.ends_at,
        timezone: event.timezone,
      },
      stats: { sold: Number(soldRow.sold) || 0, checkedIn: Number(checkedRow.count) || 0 },
    },
  };
}

export function deviceCheckIn(token: string, rawCode: string): CheckInResult {
  const db = getDb();
  const device = db.prepare("SELECT id, event_id, organizer_id, name, status FROM scanner_devices WHERE token = ?").get(token) as unknown as
    | { id: string; event_id: string; organizer_id: string; name: string; status: string }
    | undefined;
  if (!device) throw new AppError("Scanner device not found.", 404);
  if (device.status !== "active") throw new AppError("This scanner device has been revoked. Ask the organizer for a new link.", 403);

  const result = checkInTicket(rawCode, device.event_id, device.organizer_id, {
    method: "device",
    operatorId: null,
    deviceId: device.id,
    deviceName: device.name,
  });
  const now = new Date().toISOString();
  if (result.status === "ok") {
    db.prepare("UPDATE scanner_devices SET last_seen_at = ?, last_checkin_at = ? WHERE id = ?").run(now, now, device.id);
  } else if (result.status === "already") {
    db.prepare("UPDATE scanner_devices SET last_seen_at = ? WHERE id = ?").run(now, device.id);
  }
  return result;
}

