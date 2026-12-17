"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

export default function WaitlistPanel({ eventId, tierId }: { eventId: string; tierId: string }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function join() {
    if (!user) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, tierId }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Could not join waitlist."));
      setMsg("You joined the waitlist.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not join waitlist.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => void join()} disabled={busy || !user}>
        {busy ? "Joining…" : "Join waitlist"}
      </button>
      {msg ? <p style={{ marginTop: 4 }}>{msg}</p> : null}
      {!user ? <p>Sign in to join the waitlist.</p> : null}
    </div>
  );
}