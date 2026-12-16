"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, LoaderCircle, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-context";

type AuthGateProps = {
  icon: ReactNode;
  eyebrow: string;
  title: ReactNode;
  copy: string;
};

export default function AuthGate({ icon, eyebrow, title, copy }: AuthGateProps) {
  const { openAuth, signInDemo, toast } = useAuth();
  const [busy, setBusy] = useState(false);

  async function handleDemo() {
    if (busy) return;
    setBusy(true);
    try {
      await signInDemo();
      toast("You are in the demo account.", "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not open the demo account.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container">
      <div className="gate reveal">
        <div className="gate-icon">{icon}</div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="gate-title">{title}</h1>
        <p className="gate-copy">{copy}</p>
        <div className="gate-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => openAuth("signin")}>
            Sign in <ArrowRight size={17} />
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={handleDemo} disabled={busy}>
            {busy ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />} Use the demo account
          </button>
        </div>
        <p className="gate-note">
          Demo account: <code>maya@entry.demo</code> · password <code>entry123</code>
        </p>
      </div>
    </div>
  );
}
