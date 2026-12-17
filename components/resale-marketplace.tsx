"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

type Listing = { id: string; ticket_id: string; price_cents: number; created_at: string; code: string; title: string };

export default function ResaleMarketplace() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/resale");
    if (res.ok) {
      const data = await res.json();
      setListings(data.listings ?? []);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function buy(id: string, priceCents: number) {
    if (!user) return;
    setBusy(id);
    try {
      const res = await fetch(`/api/resale/${id}/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedPriceCents: priceCents }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Could not buy listing."));
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      await load();
      window.alert("Purchase complete.");
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Could not buy listing.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <h2>Resale marketplace</h2>
      <ul style={{ listStyle: "none", padding: 0, marginTop: 12 }}>
        {listings.map((l) => (
          <li key={l.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <strong>{l.title}</strong> · {l.code} · {(l.price_cents / 100).toFixed(2)} KES
            {user ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginLeft: 8 }}
                onClick={() => void buy(l.id, l.price_cents)}
                disabled={busy === l.id}
              >
                {busy === l.id ? "Buying…" : "Buy"}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {listings.length === 0 ? <p>No listings.</p> : null}
    </div>
  );
}