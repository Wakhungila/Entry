"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export default function TransferAcceptPage() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!token) setStatus("Missing token.");
  }, [token]);

  async function accept() {
    const res = await fetch(`/api/tickets/transfer/accept?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`);
    const data = await res.json().catch(() => ({}));
    setStatus(res.ok ? "Transfer accepted." : (data.error ?? "Failed."));
  }

  return (
    <div className="container" style={{ padding: "24px 0", maxWidth: 480 }}>
      <h1>Accept ticket transfer</h1>
      <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" style={{ width: "100%" }} />
      <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={() => void accept()} disabled={!token || !email}>
        Accept
      </button>
      {status ? <p style={{ marginTop: 8 }}>{status}</p> : null}
    </div>
  );
}