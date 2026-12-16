import { describe, it, expect } from "vitest";
import { getDb, saveEvent, unsaveEvent, isEventSaved, getSavedEventSummaries } from "@/lib/db";

describe("saved events", () => {
  it("saves and unsaves an event", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const userId = "u_maya";
    expect(isEventSaved(userId, event.id)).toBe(false);
    saveEvent(userId, event.id);
    expect(isEventSaved(userId, event.id)).toBe(true);
    const saved = getSavedEventSummaries(userId);
    expect(saved.some((e) => e.id === event.id)).toBe(true);
    unsaveEvent(userId, event.id);
    expect(isEventSaved(userId, event.id)).toBe(false);
  });

  it("does not duplicate saved events", () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };
    const userId = "u_maya";
    saveEvent(userId, event.id);
    saveEvent(userId, event.id);
    const saved = getSavedEventSummaries(userId);
    const count = saved.filter((e) => e.id === event.id).length;
    expect(count).toBe(1);
    unsaveEvent(userId, event.id);
  });
});
