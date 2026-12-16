"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth, type AuthMode } from "@/components/auth-context";
import type { User } from "@/lib/types";

type AuthPanelProps = {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onSuccess?: (user: User, method: "password" | "demo" | "admin") => void;
  heading?: string;
  sub?: string;
  showAdminDemo?: boolean;
};

export default function AuthPanel({ mode, onModeChange, onSuccess, heading, sub, showAdminDemo = true }: AuthPanelProps) {
  const { signIn, signUp, signInDemo, signInAdminDemo } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);

  function switchMode(next: AuthMode) {
    if (next === mode) return;
    setError("");
    onModeChange(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || demoBusy || adminBusy) return;
    setError("");
    const cleanEmail = email.trim();
    if (mode === "signup" && name.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    try {
      const user = mode === "signin" ? await signIn(cleanEmail, password) : await signUp(name, cleanEmail, password);
      onSuccess?.(user, "password");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete that. Try again.");
    } finally {
      setBusy(false);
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
              ? "Sign in to get your tickets, or take a look around with the demo account."
              : "One account for your tickets, your wallet, and the events you host.")}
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

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {mode === "signup" ? (
          <label className="field">
            <span>Full name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Maya Okafor"
              autoComplete="name"
              data-autofocus
            />
          </label>
        ) : null}
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            data-autofocus={mode === "signin" ? true : undefined}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </label>

        {error ? (
          <div className="form-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        ) : null}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy || demoBusy || adminBusy}>
          {busy ? (
            <>
              <LoaderCircle size={18} className="spin" />
              {mode === "signin" ? "Signing in…" : "Creating account…"}
            </>
          ) : (
            <>
              {mode === "signin" ? "Sign in" : "Create account"}
              <ArrowRight size={17} />
            </>
          )}
        </button>
      </form>

      <div className="auth-divider">
        <span>or skip the form</span>
      </div>

      <button type="button" className="btn btn-secondary btn-block" onClick={handleDemo} disabled={busy || demoBusy || adminBusy}>
        {demoBusy ? <LoaderCircle size={17} className="spin" /> : <Sparkles size={17} />}
        Explore the demo account
      </button>
      <p className="auth-demo-note">
        Demo: <code>maya@entry.demo</code> · comes with tickets and five events to manage.
      </p>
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
          <p className="auth-demo-note">
            Admin: <code>admin@entry.demo</code> · password <code>admin123</code>
          </p>
        </>
      ) : null}
    </div>
  );
}
