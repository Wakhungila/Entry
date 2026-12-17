"use client";
import { useEffect, useState } from "react";

type Row = { id: string; title: string; startsAt: string; capacity: number; sold: number; checkedIn: number; revenueCents: number; conversion: number; noShowRate: number };

export default function OrganizerAnalyticsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    fetch("/api/organizer/analytics").then((r) => r.json()).then((d) => setRows(d.events ?? []));
  }, []);
  return (
    <main className="container" style={{ padding: "2rem 1rem" }}>
      <h1>Analytics</h1>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th>Event</th><th>Sold/Cap</th><th>Revenue</th><th>Conversion</th><th>No-show</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.title}</td>
              <td>{r.sold}/{r.capacity}</td>
              <td>${(r.revenueCents / 100).toFixed(2)}</td>
              <td>{(r.conversion * 100).toFixed(1)}%</td>
              <td>{(r.noShowRate * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
