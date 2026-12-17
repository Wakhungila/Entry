import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getOrganizerEvents } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const events = getOrganizerEvents(user.id);
  const breakdown = events.map((e) => ({
    id: e.id,
    title: e.title,
    startsAt: e.startsAt,
    capacity: e.capacity,
    sold: e.sold,
    checkedIn: e.checkedIn,
    revenueCents: e.grossCents,
    conversion: e.capacity > 0 ? e.sold / e.capacity : 0,
    noShowRate: e.sold > 0 ? 1 - e.checkedIn / e.sold : 0,
  }));
  return NextResponse.json({ events: breakdown });
}
