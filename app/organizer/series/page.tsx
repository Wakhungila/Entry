"use client";
import { useEffect, useState } from "react";

type Series = { id: string; title: string; rrule: string; created_at: string };

export default function SeriesPage() {
  const [series, setSeries] = useState<Series[]>([]);
  const [title, setTitle] = useState("");
  const [rrule, setRrule] = useState("");
  async function load() { const r = await fetch("/api/organizer/series"); const d = await r.json(); setSeries(d.series ?? []); }
  useEffect(() => { load(); }, []);
  async function create() {
    await fetch("/api/organizer/series", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, rrule }) });
    setTitle(""); setRrule(""); load();
  }
  return (
    <main className="container" style={{ padding: "2rem 1rem" }}>
      <h1>Event series</h1>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Series title" />
        <input value={rrule} onChange={(e) => setRrule(e.target.value)} placeholder="RRULE (optional)" />
        <button onClick={create}>Create</button>
      </div>
      <ul>{series.map((s) => <li key={s.id}>{s.title} {s.rrule && `(${s.rrule})`}</li>)}</ul>
    </main>
  );
}
