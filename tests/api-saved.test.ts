import { describe, it, expect, vi, beforeAll } from "vitest";
import { getDb, createSession } from "@/lib/db";

// Mock next/headers cookies() to return a token we control.
let currentToken: string | null = null;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "entry_session" && currentToken ? { value: currentToken } : undefined,
  }),
}));

import { GET as getSaved, POST as postSaved, DELETE as deleteSaved } from "@/app/api/saved/route";

describe("saved events API", () => {
  beforeAll(() => {
    const db = getDb();
    const user = db.prepare("SELECT id FROM users WHERE id = 'u_maya'").get() as { id: string } | undefined;
    if (!user) throw new Error("seed user missing");
    currentToken = createSession("u_maya");
  });

  it("returns 401 when not signed in", async () => {
    const saved = currentToken;
    currentToken = null;
    const res = await getSaved();
    expect(res.status).toBe(401);
    currentToken = saved;
  });

  it("saves and unsaves an event via API", async () => {
    const db = getDb();
    const event = db.prepare("SELECT id FROM events LIMIT 1").get() as { id: string };

    const saveRes = await postSaved(
      new Request("http://localhost/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id }),
      }),
    );
    expect(saveRes.status).toBe(200);
    const saveData = await saveRes.json();
    expect(saveData.saved).toBe(true);

    const listRes = await getSaved();
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.events.some((e: { id: string }) => e.id === event.id)).toBe(true);

    const delRes = await deleteSaved(
      new Request("http://localhost/api/saved", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id }),
      }),
    );
    expect(delRes.status).toBe(200);
    const delData = await delRes.json();
    expect(delData.saved).toBe(false);
  });

  it("returns 404 for unknown event", async () => {
    const res = await postSaved(
      new Request("http://localhost/api/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: "nope" }),
      }),
    );
    expect(res.status).toBe(404);
  });
});
