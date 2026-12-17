"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

export default function ReferralsPanel() {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discountCents: 500, commissionCents: 500 }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Could not create referral."));
      const data = await res.json();
      setCode(data.code);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create referral.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) return <p>Sign in to create referrals.</p>;

  return (
    <div>
      <h2>Referrals</h2>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => void create()} disabled={busy}>
        {busy ? "Creating…" : "Create referral code"}
      </button>
      {code ? <p style={{ marginTop: 8 }}>Your code: <strong>{code}</strong></p> : null}
      {error ? <p className="form-error">{error}</p> : null}
    </div>
  );
}