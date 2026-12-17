"use client";

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { money } from "@/lib/format";

type Summary = { totalRevenue: number; totalTickets: number; totalCheckedIn: number; totalRefunded: number; eventCount: number; orderCount: number };
type TopEvent = { id: string; title: string; grossCents: number; sold: number; checkedIn: number };

export default function AdminAnalytics() {
  const [data, setData] = useState<{ summary: Summary; topEvents: TopEvent[]; byCategory: Record<string, { revenue: number; tickets: number; events: number }>; checkInRate: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/analytics")
      .then((r) => r.json())
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="admin-panel"><p className="panel-loading">Loading…</p></div>;
  if (!data) return <div className="admin-panel"><p>Failed to load.</p></div>;

  return (
    <div className="admin-panel">
      <div className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1 className="page-title">Analytics</h1>
          <p className="page-sub">Revenue, tickets, and check-in breakdown.</p>
        </div>
      </div>
      <div className="stat-grid">
        <div className="stat-card dark"><div className="stat-label">Revenue</div><div className="stat-value">{money(data.summary.totalRevenue)}</div></div>
        <div className="stat-card"><div className="stat-label">Tickets sold</div><div className="stat-value">{data.summary.totalTickets}</div></div>
        <div className="stat-card"><div className="stat-label">Checked in</div><div className="stat-value">{data.summary.totalCheckedIn}</div><div className="stat-foot">{data.checkInRate}% rate</div></div>
        <div className="stat-card"><div className="stat-label">Refunded</div><div className="stat-value">{money(data.summary.totalRefunded)}</div></div>
      </div>
      <h2 className="section-title" style={{ marginTop: 24 }}>Top events</h2>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Event</th><th>Revenue</th><th>Sold</th><th>Checked in</th></tr></thead>
          <tbody>
            {data.topEvents.map((e) => (
              <tr key={e.id}><td>{e.title}</td><td>{money(e.grossCents)}</td><td>{e.sold}</td><td>{e.checkedIn}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="section-title" style={{ marginTop: 24 }}>By category</h2>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Category</th><th>Events</th><th>Tickets</th><th>Revenue</th></tr></thead>
          <tbody>
            {Object.entries(data.byCategory).map(([cat, v]) => (
              <tr key={cat}><td>{cat}</td><td>{v.events}</td><td>{v.tickets}</td><td>{money(v.revenue)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
