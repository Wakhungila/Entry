"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-context";
import { errorMessage } from "@/lib/http";

export default function AdminSignInButton({ className }: { className?: string }) {
  const { signInAdminDemo } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await signInAdminDemo();
      router.push("/admin");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the admin demo account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className ?? "btn btn-secondary btn-lg"} onClick={handleClick} disabled={busy}>
        {busy ? "Signing in…" : "Sign in as admin (demo)"}
      </button>
      {error ? <p className="form-error">{error}</p> : null}
    </>
  );
}