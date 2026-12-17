import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getAdminEvents, getAdminOrders } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    const events = getAdminEvents();
    const orders = getAdminOrders({ limit: 500 });
    const totalRevenue = events.reduce((s, e) => s + e.grossCents, 0);
    const totalTickets = events.reduce((s, e) => s + e.sold, 0);
    const totalCheckedIn = events.reduce((s, e) => s + e.checkedIn, 0);
    const totalRefunded = orders.reduce((s, o) => s + (o.status === "refunded" ? o.totalCents : 0), 0);
    const topEvents = [...events].sort((a, b) => b.grossCents - a.grossCents).slice(0, 5);
    const byCategory: Record<string, { revenue: number; tickets: number; events: number }> = {};
    for (const e of events) {
      if (!byCategory[e.category]) byCategory[e.category] = { revenue: 0, tickets: 0, events: 0 };
      byCategory[e.category].revenue += e.grossCents;
      byCategory[e.category].tickets += e.sold;
      byCategory[e.category].events += 1;
    }
    return NextResponse.json({
      summary: { totalRevenue, totalTickets, totalCheckedIn, totalRefunded, eventCount: events.length, orderCount: orders.length },
      topEvents,
      byCategory,
      checkInRate: totalTickets > 0 ? Math.round((totalCheckedIn / totalTickets) * 100) : 0,
    });
  } catch (error) {
    return NextResponse.json({ error: "Failed to load analytics." }, { status: 500 });
  }
}
