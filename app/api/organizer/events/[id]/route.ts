import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getAttendees, getOwnedEvent } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage events.", 401);
  const { id } = await context.params;
  const event = getOwnedEvent(id, user.id);
  if (!event) return jsonError("Event not found.", 404);

  const attendees = getAttendees(id);
  const grossCents = event.tiers.reduce((sum, tier) => sum + tier.priceCents * tier.sold, 0);
  const checkedIn = attendees.filter((attendee) => attendee.checkedInAt !== null).length;
  const orders = new Set(attendees.map((attendee) => attendee.orderReference)).size;

  return NextResponse.json({
    event,
    attendees,
    stats: {
      grossCents,
      sold: event.sold,
      capacity: event.capacity,
      remaining: event.remaining,
      checkedIn,
      orders,
    },
  });
}
