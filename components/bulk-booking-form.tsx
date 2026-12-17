"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

export default function BulkBookingForm() {
  const { user } = useAuth();
  const [eventId, setEventId] = useState("");
  const [tierId, setTierId] = useState("");
  const [names, setNames] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setMsg("");
    const attendees = names.split("\\n").map((n) => n.trim()).filter(Boolean).map((name) => ({ name }));
    try {
      const res = await fetch("/api/bookings/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, tierId, attendees }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Bulk booking failed."));
      const data = await res.json();
      setMsg(`Created order ${data.reference}. Total ${(data.totalCents / 100).toFixed(2)}.`);
    } catch (caught) {
      setMsg(caught instanceof Error ? caught.message : "Bulk booking failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return <p>Sign in to use bulk booking.</p>;

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 8, maxWidth: 480 }}>
      <input value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Event ID" />
      <input value={tierId} onChange={(e) => setTierId(e.target.value)} placeholder="Tier ID" />
      <textarea value={names} onChange={(e) => setNames(e.target.value)} placeholder="One name per line" rows={6} />
      <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
        {busy ? "Booking…" : "Book"}
      </button>
      {msg ? <p>{msg}</p> : null}
    </form>
  );
}