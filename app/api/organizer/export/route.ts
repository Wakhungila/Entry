import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = getDb();
  const rows = db.prepare(`
    SELECT o.reference, o.buyer_name, o.buyer_email, e.title, o.total_cents, o.status, o.created_at
    FROM orders o JOIN events e ON e.id = o.event_id
    WHERE e.organizer_id = ? ORDER BY o.created_at DESC
  `).all(user.id) as any[];
  const header = "reference,buyer_name,buyer_email,event,total_cents,status,created_at\n";
  const body = rows.map((r) => [r.reference, r.buyer_name, r.buyer_email, r.title, r.total_cents, r.status, r.created_at].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  return new NextResponse(header + body, { headers: { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=orders.csv" } });
}
