"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, LoaderCircle, ShieldCheck, Sparkles, KeyRound } from "lucide-react";
import { useAuth, type AuthMode } from "@/components/auth-context";
import type { User } from "@/lib/types";

type AuthPanelProps = {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onSuccess?: (user: User, method: "otp" | "demo" | "admin" | "passkey") => void;
  heading?: string;
  sub?: string;
  showAdminDemo?: boolean;
};

export default function AuthPanel({ mode, onModeChange, onSuccess, heading, sub, showAdminDemo = true }: AuthPanelProps) {
  const { requestOtp, verifyOtp, signInDemo, signInAdminDemo } = useAuth();
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"request" | "verify">("request");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const isIpHost = typeof window !== "undefined" && /^\d{1,3}(\.\d{1,3}){3}$/.test(window.location.hostname);

  function switchMode(next: AuthMode) {
    if (next === mode) return;
    setError("");
    onModeChange(next);
  }

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const clean = identifier.trim();
    if (!clean) {
      setError("Enter your email or phone number.");
      return;
    }
    setBusy(true);
    try {
      await requestOtp(clean, mode === "signup" ? "signup" : "signin");
      setStep("verify");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not send the code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const clean = identifier.trim();
    if (!/^[0-9]{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (mode === "signup" && name.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    setBusy(true);
    try {
      const user = await verifyOtp(clean, code.trim(), mode === "signup" ? name.trim() : undefined, mode === "signup" ? "signup" : "signin");
      onSuccess?.(user, "otp");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not verify the code.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePasskey() {
    if (passkeyBusy) return;
    setError("");
    setPasskeyBusy(true);
    try {
      const { startAuthentication } = await import("@simplewebauthn/browser");
      const optRes = await fetch("/api/auth/passkey/login/options", { method: "POST" });
      if (!optRes.ok) throw new Error("Could not start passkey sign-in.");
      const { options, challengeToken } = await optRes.json();
      const assertion = await startAuthentication({ optionsJSON: options });
      const verRes = await fetch("/api/auth/passkey/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: assertion, challengeToken }),
      });
      if (!verRes.ok) throw new Error(await (async () => { try { return (await verRes.json()).error; } catch { return "Passkey sign-in failed."; } })());
      const data = (await verRes.json()) as { user: User };
      onSuccess?.(data.user, "passkey");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Passkey sign-in failed.");
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function handleDemo() {
    if (busy || demoBusy || adminBusy) return;
    setError("");
    setDemoBusy(true);
    try {
      const user = await signInDemo();
      onSuccess?.(user, "demo");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the demo account.");
    } finally {
      setDemoBusy(false);
    }
  }

  async function handleAdminDemo() {
    if (busy || demoBusy || adminBusy) return;
    setError("");
    setAdminBusy(true);
    try {
      const user = await signInAdminDemo();
      onSuccess?.(user, "admin");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not open the admin demo account.");
    } finally {
      setAdminBusy(false);
    }
  }

  return (
    <div className="auth-panel">
      <div className="auth-head">
        <p className="eyebrow">{mode === "signin" ? "Welcome back" : "Join Entry"}</p>
        <h2>{heading ?? (mode === "signin" ? "Good to see you again." : "Make an account.")}</h2>
        <p>
          {sub ??
            (mode === "signin"
              ? "Sign in with a code sent to your email or phone. No password needed."
              : "One account for your tickets, your wallet, and the events you host. We send a code to confirm.")}
        </p>
      </div>

      <div className="auth-tabs" role="tablist" aria-label="Account option">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signin"}
          className={`auth-tab ${mode === "signin" ? "active" : ""}`}
          onClick={() => switchMode("signin")}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          className={`auth-tab ${mode === "signup" ? "active" : ""}`}
          onClick={() => switchMode("signup")}
        >
          Create account
        </button>
      </div>

      {step === "request" ? (
        <form className="auth-form" onSubmit={handleRequest} noValidate>
          {mode === "signup" ? (
            <label className="field">
              <span>Full name</span>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Maya Okafor"
                autoComplete="name"
              />
            </label>
          ) : null}
          <label className="field">
            <span>Email or phone number</span>
            <input
              type="text"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="you@example.com or +2547..."
              autoComplete="username"
              data-autofocus
            />
          </label>

          {error ? (
            <div className="form-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle size={18} className="spin" />
                Sending code…
              </>
            ) : (
              <>
                Send code
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>
      ) : (
        <form className="auth-form" onSubmit={handleVerify} noValidate>
          <label className="field">
            <span>6-digit code</span>
            <input
              type="text"
              inputMode="numeric"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
              placeholder="123456"
              autoComplete="one-time-code"
              data-autofocus
            />
          </label>
          <p className="auth-demo-note">Sent to {identifier}. Code expires in 5 minutes.</p>

          {error ? (
            <div className="form-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? (
              <>
                <LoaderCircle size={18} className="spin" />
                Verifying…
              </>
            ) : (
              <>
                Verify and continue
                <ArrowRight size={17} />
              </>
            )}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => { setStep("request"); setCode(""); setError(""); }}
            disabled={busy}
          >
            Use a different number or email
          </button>
        </form>
      )}

      {step === "request" ? (
        isIpHost ? (
          <p className="auth-demo-note">
            Passkeys need a domain name (like localhost or a real site). You are on an IP address, so passkey sign-in is not available here. Use the code sign-in above.
          </p>
        ) : (
          <button type="button" className="btn btn-secondary btn-block" onClick={handlePasskey} disabled={passkeyBusy || busy}>
            {passkeyBusy ? <LoaderCircle size={17} className="spin" /> : <KeyRound size={17} />}
            Sign in with a passkey
          </button>
        )
      ) : null}

      <div className="auth-divider">
        <span>or skip the form</span>
      </div>

      <button type="button" className="btn btn-secondary btn-block" onClick={handleDemo} disabled={busy || demoBusy || adminBusy}>
        {demoBusy ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />}
        Explore the demo account
      </button>
      {showAdminDemo ? (
        <>
          <button
            type="button"
            className="btn btn-secondary btn-block auth-admin-btn"
            onClick={handleAdminDemo}
            disabled={busy || demoBusy || adminBusy}
          >
            {adminBusy ? <LoaderCircle size={17} className="spin" /> : <ShieldCheck size={17} />}
            Open the admin demo
          </button>
        </>
      ) : null}
    </div>
  );
}