"use client";

import { useEffect, useState } from "react";
import { errorMessage } from "@/lib/http";

type User = { id: string; name: string; email: string; kyc_status: string };

export default function KycAdmin() {
  const [users, setUsers] = useState<User[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/admin/kyc");
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users ?? []);
    }
  }

  useEffect(() => { void load(); }, []);

  async function update(id: string, status: string) {
    setBusy(id);
    try {
      const res = await fetch("/api/admin/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: id, status }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Update failed."));
      await load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <h1>KYC review</h1>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {users.map((u) => (
          <li key={u.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between" }}>
            <span>{u.name} ({u.email}) · {u.kyc_status}</span>
            <span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void update(u.id, "approved")} disabled={busy === u.id}>Approve</button>
              <button type="button" className="btn btn-secondary btn-sm" style={{ marginLeft: 8 }} onClick={() => void update(u.id, "rejected")} disabled={busy === u.id}>Reject</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}