"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Globe,
  LoaderCircle,
  Mail,
  Phone,
  Save,
  Settings,
  Smartphone,
  KeyRound,
} from "lucide-react";
import AuthGate from "@/components/auth-gate";
import { useAuth } from "@/components/auth-context";
import { roleLabel } from "@/components/admin/admin-ui";
import { errorMessage } from "@/lib/http";
import { initials } from "@/lib/format";
import type { OrganizerProfile } from "@/lib/types";

type FormState = {
  orgName: string;
  contactEmail: string;
  contactPhone: string;
  website: string;
  bio: string;
};

export default function OrganizerSettings() {
  const { user, toast } = useAuth();
  const [profile, setProfile] = useState<OrganizerProfile | null>(null);
  const [form, setForm] = useState<FormState>({ orgName: "", contactEmail: "", contactPhone: "", website: "", bio: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyMsg, setPasskeyMsg] = useState("");
  const [passkeys, setPasskeys] = useState<{ id: string; transports: string }[]>([]);
  const isIpHost = typeof window !== "undefined" && /^\d{1,3}(\.\d{1,3}){3}$/.test(window.location.hostname);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/organizer/profile", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load your profile."));
      const data = (await response.json()) as { profile: OrganizerProfile };
      setProfile(data.profile);
      setForm({
        orgName: data.profile.orgName || data.profile.accountName,
        contactEmail: data.profile.contactEmail || data.profile.accountEmail,
        contactPhone: data.profile.contactPhone,
        website: data.profile.website,
        bio: data.profile.bio,
      });
      const pkRes = await fetch("/api/auth/passkey/list", { cache: "no-store" });
      if (pkRes.ok) {
        const pkData = (await pkRes.json()) as { passkeys: { id: string; transports: string }[] };
        setPasskeys(pkData.passkeys ?? []);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load your profile.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFormError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFormError("");
    if (form.orgName.trim().length < 2) {
      setFormError("Organization name must be at least 2 characters.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/organizer/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not save your profile."));
      const data = (await response.json()) as { profile: OrganizerProfile };
      setProfile(data.profile);
      setForm({
        orgName: data.profile.orgName || data.profile.accountName,
        contactEmail: data.profile.contactEmail,
        contactPhone: data.profile.contactPhone,
        website: data.profile.website,
        bio: data.profile.bio,
      });
      toast("Profile saved. It shows on your public event pages.", "success");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not save your profile.";
      setFormError(message);
      toast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPasskey() {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    setPasskeyMsg("");
    try {
      const { startRegistration } = await import("@simplewebauthn/browser");
      const optRes = await fetch("/api/auth/passkey/register/options", { method: "POST" });
      if (!optRes.ok) throw new Error("Could not start passkey registration.");
      const { options, challengeToken } = await optRes.json();
      const attestation = await startRegistration({ optionsJSON: options });
      const verRes = await fetch("/api/auth/passkey/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: attestation, challengeToken }),
      });
      if (!verRes.ok) throw new Error("Could not save passkey.");
      const pkRes = await fetch("/api/auth/passkey/list", { cache: "no-store" });
      if (pkRes.ok) setPasskeys(((await pkRes.json()) as { passkeys: { id: string; transports: string }[] }).passkeys ?? []);
      setPasskeyMsg("Passkey added. You can now sign in with it.");
      toast("Passkey added.", "success");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not add passkey.";
      setPasskeyMsg(message);
      toast(message, "error");
    } finally {
      setPasskeyBusy(false);
    }
  }

  async function handleRemovePasskey(id: string) {
    if (passkeyBusy) return;
    setPasskeyBusy(true);
    try {
      const res = await fetch(`/api/auth/passkey/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await errorMessage(res, "Could not remove passkey."));
      setPasskeys((current) => current.filter((p) => p.id !== id));
      setPasskeyMsg("Passkey removed.");
      toast("Passkey removed.", "success");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not remove passkey.";
      setPasskeyMsg(message);
      toast(message, "error");
    } finally {
      setPasskeyBusy(false);
    }
  }

  if (!user) {
    return (
      <AuthGate
        icon={<Settings size={26} />}
        eyebrow="Organizer settings"
        title={
          <>
            Tell people <em>who you are.</em>
          </>
        }
        copy="Sign in to set your organization name, contact details, and the public bio that appears on your event pages."
      />
    );
  }

  const displayName = form.orgName.trim() || user.name;
  const dirty =
    profile !== null &&
    (form.orgName !== (profile.orgName || profile.accountName) ||
      form.contactEmail !== (profile.contactEmail || profile.accountEmail) ||
      form.contactPhone !== profile.contactPhone ||
      form.website !== profile.website ||
      form.bio !== profile.bio);

  return (
    <div className="form-page">
      <div className="container">
        <Link href="/organize" className="crumb back-crumb">
          <ArrowLeft size={15} /> Back to organizer studio
        </Link>

        <div className="page-head reveal">
          <div>
            <p className="eyebrow">Organizer settings</p>
            <h1 className="page-title">
              Your host <em>identity.</em>
            </h1>
            <p className="page-sub">
              This is how your organization appears on event pages, host cards, and ticket receipts. Changes go live as soon as you save.
            </p>
          </div>
          <Link href="/organize" className="btn btn-secondary">
            <CalendarDays size={16} /> My events
          </Link>
        </div>

        {error ? (
          <div className="panel-error" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : null}

        {loading && !profile ? (
          <div className="panel-loading">
            <LoaderCircle size={21} className="spin" /> Loading your profile…
          </div>
        ) : null}

        {profile ? (
          <div className="form-layout org-settings-layout">
            <div className="form-main">
              <form className="form-card org-settings-form" onSubmit={handleSubmit} noValidate>
                <div className="form-card-head">
                  <div>
                    <p className="eyebrow">Profile settings</p>
                    <h2>
                      Public details <span>Live on your event pages</span>
                    </h2>
                  </div>
                </div>

                <div className="field-grid two">
                  <label className="field">
                    <span>Organization name</span>
                    <input
                      type="text"
                      value={form.orgName}
                      onChange={(event) => update("orgName", event.target.value)}
                      placeholder="Maya Okafor Presents"
                      maxLength={80}
                      autoComplete="organization"
                    />
                  </label>
                  <label className="field">
                    <span>Public contact email</span>
                    <input
                      type="email"
                      value={form.contactEmail}
                      onChange={(event) => update("contactEmail", event.target.value)}
                      placeholder="hello@yourorg.com"
                      maxLength={120}
                      autoComplete="email"
                    />
                  </label>
                </div>

                <div className="field-grid two">
                  <label className="field">
                    <span>
                      Phone <small>optional</small>
                    </span>
                    <input
                      type="tel"
                      value={form.contactPhone}
                      onChange={(event) => update("contactPhone", event.target.value)}
                      placeholder="+1 212 555 0142"
                      maxLength={30}
                      autoComplete="tel"
                    />
                  </label>
                  <label className="field">
                    <span>
                      Website <small>optional</small>
                    </span>
                    <input
                      type="text"
                      value={form.website}
                      onChange={(event) => update("website", event.target.value)}
                      placeholder="yourorg.com"
                      maxLength={140}
                      autoComplete="url"
                    />
                  </label>
                </div>

                <label className="field">
                  <span>
                    Public bio <small>{form.bio.length}/500</small>
                  </span>
                  <textarea
                    rows={4}
                    value={form.bio}
                    onChange={(event) => update("bio", event.target.value)}
                    placeholder="A sentence or two about the events you host and what makes them yours."
                    maxLength={500}
                  />
                </label>

                {formError ? (
                  <div className="form-error" role="alert">
                    <AlertCircle size={16} />
                    <span>{formError}</span>
                  </div>
                ) : null}

                <div className="org-settings-actions">
                  <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !dirty}>
                    {busy ? <LoaderCircle size={17} className="spin" /> : <Save size={17} />}
                    {busy ? "Saving…" : dirty ? "Save changes" : "Saved"}
                  </button>
                  {dirty ? (
                    <button
                      type="button"
                      className="btn btn-secondary btn-lg"
                      onClick={() =>
                        setForm({
                          orgName: profile.orgName || profile.accountName,
                          contactEmail: profile.contactEmail || profile.accountEmail,
                          contactPhone: profile.contactPhone,
                          website: profile.website,
                          bio: profile.bio,
                        })
                      }
                      disabled={busy}
                    >
                      Discard changes
                    </button>
                  ) : (
                    <span className="org-saved-note">
                      <CheckCircle2 size={15} /> Everything is up to date
                    </span>
                  )}
                </div>

                <div className="org-settings-passkey">
                  <div>
                    <h3>Passkey sign-in</h3>
                    <p>Add a passkey so you can sign in with your device instead of a code.</p>
                  </div>
                  {isIpHost ? (
                    <p className="auth-demo-note">
                      Passkeys need a domain name (like localhost or a real site). You are on an IP address, so adding a passkey is not available here.
                    </p>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={handleAddPasskey} disabled={passkeyBusy}>
                      {passkeyBusy ? <LoaderCircle size={17} className="spin" /> : <KeyRound size={17} />}
                      {passkeyBusy ? "Adding…" : "Add a passkey"}
                    </button>
                  )}
                  {passkeyMsg ? <p className="auth-demo-note">{passkeyMsg}</p> : null}
                  {passkeys.length > 0 ? (
                    <ul className="auth-demo-note" style={{ listStyle: "none", padding: 0, margin: "0.5rem 0 0" }}>
                      {passkeys.map((p) => (
                        <li key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                          <span>Passkey ({p.transports || "device"})</span>
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleRemovePasskey(p.id)} disabled={passkeyBusy}>
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </form>

              <section className="panel org-settings-tip">
                <div className="org-settings-tip-icon">
                  <Smartphone size={20} />
                </div>
                <div>
                  <h3>Scanner devices live with each event</h3>
                  <p>
                    Open an event from the organizer studio and scroll to <strong>Scanner devices</strong> to add door phones, copy a scanner
                    link, or revoke a device. Each device gets its own check-in record.
                  </p>
                  <Link href="/organize" className="admin-text-link">
                    Go to my events <ArrowLeft size={13} />
                  </Link>
                </div>
              </section>
            </div>

            <aside className="form-side org-settings-side">
              <section className="panel org-account-card">
                <p className="eyebrow">Host card preview</p>
                <div className="org-preview">
                  <span className="host-avatar">{initials(displayName)}</span>
                  <div>
                    <span>Hosted by</span>
                    <strong>{displayName}</strong>
                  </div>
                </div>
                <p className="org-preview-bio">
                  {form.bio.trim() || "Your public bio will appear here. Add a line or two about the nights you host."}
                </p>
                <ul className="org-preview-contact">
                  {form.contactEmail.trim() ? (
                    <li>
                      <Mail size={14} /> {form.contactEmail.trim()}
                    </li>
                  ) : null}
                  {form.contactPhone.trim() ? (
                    <li>
                      <Phone size={14} /> {form.contactPhone.trim()}
                    </li>
                  ) : null}
                  {form.website.trim() ? (
                    <li>
                      <Globe size={14} /> {form.website.trim().replace(/^https?:\/\//, "")}
                    </li>
                  ) : null}
                </ul>
              </section>

              <section className="panel org-account-card">
                <p className="eyebrow">Account</p>
                <div className="org-account-rows">
                  <div>
                    <span>Name</span>
                    <strong>{profile.accountName}</strong>
                  </div>
                  <div>
                    <span>Sign-in email</span>
                    <strong>{profile.accountEmail}</strong>
                  </div>
                  <div>
                    <span>Role</span>
                    <strong>
                      <span className="admin-pill ok">{roleLabel(profile.role)}</span>
                    </strong>
                  </div>
                </div>
                <p className="org-account-note">
                  Your sign-in email stays private. To change it, contact the site admin.
                </p>
              </section>
            </aside>
          </div>
        ) : null}
      </div>
    </div>
  );
}
