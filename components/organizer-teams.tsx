"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

type Member = { id: string; user_id: string; role: string; created_at: string; name: string; email: string };

export default function OrganizerTeams() {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/organizer/teams");
    if (res.ok) {
      const data = await res.json();
      setMembers(data.members ?? []);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/organizer/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      if (!res.ok) throw new Error(await errorMessage(res, "Could not add member."));
      setEmail("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add member.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await fetch(`/api/organizer/teams/${id}`, { method: "DELETE" });
    await load();
  }

  if (!user) return <p>Sign in to manage your team.</p>;

  return (
    <div>
      <h2>Team members</h2>
      <form onSubmit={add} style={{ marginTop: 8 }}>
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
        <select value={role} onChange={(e) => setRole(e.target.value)} style={{ marginLeft: 8 }}>
          <option value="staff">Staff</option>
          <option value="manager">Manager</option>
        </select>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy} style={{ marginLeft: 8 }}>
          {busy ? "Adding…" : "Add"}
        </button>
        {error ? <p className="form-error">{error}</p> : null}
      </form>
      <ul style={{ marginTop: 12, listStyle: "none", padding: 0 }}>
        {members.map((m) => (
          <li key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
            <span>{m.name} ({m.email}) · {m.role}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void remove(m.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}