"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bot,
  Globe,
  LoaderCircle,
  Mail,
  Plus,
  RefreshCw,
  ShieldBan,
  ShieldCheck,
  Trash2,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import {
  AdminError,
  AdminLoading,
  AdminPageHead,
  ConfirmDialog,
  formatAdminDateTime,
  kindLabel,
} from "@/components/admin/admin-ui";
import { errorMessage } from "@/lib/http";
import Pagination, { PAGE_SIZE } from "@/components/pagination";
import type { AccessHit, AccessKind, AccessRule, AdminAccount } from "@/lib/types";

type AccessData = { rules: AccessRule[]; hits: AccessHit[]; currentIp: string };

const BOT_EXAMPLES = ["python-requests", "curl", "AhrefsBot", "HeadlessChrome"];

function kindIcon(kind: AccessKind) {
  if (kind === "ip") return <Globe size={13} />;
  if (kind === "email") return <Mail size={13} />;
  if (kind === "user") return <UserRound size={13} />;
  return <Bot size={13} />;
}

export default function AdminAccess() {
  const { toast } = useAuth();
  const [data, setData] = useState<AccessData | null>(null);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<AccessKind>("ip");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AccessRule | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [page, setPage] = useState(1);

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [accessResponse, accountResponse] = await Promise.all([
        fetch("/api/admin/access", { cache: "no-store" }),
        fetch("/api/admin/accounts", { cache: "no-store" }),
      ]);
      if (!accessResponse.ok) throw new Error(await errorMessage(accessResponse, "Could not load access rules."));
      setData((await accessResponse.json()) as AccessData);
      if (accountResponse.ok) {
        const accountData = (await accountResponse.json()) as { accounts: AdminAccount[] };
        setAccounts(accountData.accounts);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load access rules.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectableAccounts = useMemo(() => accounts.filter((account) => account.role !== "admin"), [accounts]);
  const hits24h = useMemo(
    () => (data ? data.hits.filter((hit) => new Date(hit.createdAt).getTime() > Date.now() - 86_400_000).length : 0),
    [data],
  );

  function changeKind(next: AccessKind) {
    setKind(next);
    setValue("");
    setFormError("");
  }

  async function addRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    setFormError("");
    const cleanValue = kind === "user" ? value : value.trim();
    if (!cleanValue) {
      setFormError(kind === "user" ? "Choose an account to block." : "Enter a value to block.");
      return;
    }
    setAdding(true);
    try {
      const response = await fetch("/api/admin/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, value: cleanValue, reason: reason.trim() }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not add this rule."));
      const added = (await response.json()) as { rule: AccessRule };
      toast(`${kindLabel(added.rule.kind)} rule added. It applies at once.`, "success");
      setValue("");
      setReason("");
      await load(true);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not add this rule.";
      setFormError(message);
      toast(message, "error");
    } finally {
      setAdding(false);
    }
  }

  async function confirmRemove() {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    try {
      const response = await fetch(`/api/admin/access/${removing.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not remove this rule."));
      toast("Rule removed. Access opens again for that value.", "success");
      setRemoving(null);
      await load(true);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not remove this rule.", "error");
    } finally {
      setRemoveBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <div className="container">
        <AdminPageHead
          eyebrow="Access control"
          title={
            <>
              Keep the door <em>honest.</em>
            </>
          }
          sub="Block IP addresses, email addresses, accounts, or bot signatures. Rules apply at once, before a request reaches the app."
          actions={
            <button type="button" className="btn btn-secondary" onClick={() => void load(true)} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? "spin" : ""} /> Refresh log
            </button>
          }
        />

        <div className="admin-mini-row reveal">
          <div className="admin-mini">
            <span>
              <ShieldBan size={14} /> Active rules
            </span>
            <strong>{data?.rules.length ?? 0}</strong>
            <small>
              {data ? `${data.rules.filter((rule) => rule.kind === "bot").length} bot · ${data.rules.filter((rule) => rule.kind === "ip").length} IP` : "Loading"}
            </small>
          </div>
          <div className="admin-mini">
            <span>
              <ShieldCheck size={14} /> Blocked requests · 24h
            </span>
            <strong>{hits24h}</strong>
            <small>Newest 60 are shown in the log below</small>
          </div>
          <div className="admin-mini">
            <span>Blocked since launch</span>
            <strong>{data?.hits.length ?? 0}</strong>
            <small>Recent log retained (up to 500 on the server)</small>
          </div>
          <div className="admin-mini">
            <span>Your current IP</span>
            <strong className="admin-mini-mono">{data?.currentIp ?? "…"}</strong>
            <small>Rules that match you are rejected before saving.</small>
          </div>
        </div>

        {error ? <AdminError message={error} onRetry={() => void load()} /> : null}
        {loading && !data ? <AdminLoading label="Loading access rules…" /> : null}

        {data ? (
          <>
            <div className="admin-access-grid">
              <section className="panel admin-panel">
                <div className="admin-panel-head">
                  <div>
                    <p className="eyebrow">New rule</p>
                    <h2>Block something</h2>
                  </div>
                </div>
                <form className="admin-rule-form" onSubmit={addRule} noValidate>
                  <label className="field">
                    <span>Rule type</span>
                    <select value={kind} onChange={(event) => changeKind(event.target.value as AccessKind)}>
                      <option value="ip">IP address</option>
                      <option value="email">Email address</option>
                      <option value="user">Account</option>
                      <option value="bot">Bot signature (user agent)</option>
                    </select>
                  </label>

                  {kind === "user" ? (
                    <label className="field">
                      <span>Account</span>
                      <select value={value} onChange={(event) => setValue(event.target.value)}>
                        <option value="">Choose an account…</option>
                        {selectableAccounts.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name} · {account.email}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : kind === "ip" ? (
                    <label className="field">
                      <span>IP address</span>
                      <input
                        type="text"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder="203.0.113.7"
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </label>
                  ) : kind === "email" ? (
                    <label className="field">
                      <span>Email address</span>
                      <input
                        type="email"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder="name@example.com"
                        autoComplete="off"
                        spellCheck={false}
                      />
                    </label>
                  ) : (
                    <label className="field">
                      <span>Bot signature</span>
                      <input
                        type="text"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                        placeholder="python-requests"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={80}
                      />
                    </label>
                  )}

                  <p className="admin-rule-hint">
                    {kind === "ip" && (
                      <>
                        One address, for example <code>203.0.113.7</code>. Your current IP is <code>{data.currentIp}</code>. Blocked IPs
                        get a custom 403 page before the app loads.
                      </>
                    )}
                    {kind === "email" && "Blocks sign-up, sign-in, and ticket delivery to this email address. Existing sessions end at once."}
                    {kind === "user" && "The account is signed out and locked out at once. Admin accounts cannot be blocked."}
                    {kind === "bot" && (
                      <>
                        Matches part of the browser&apos;s User-Agent string, ignoring case. For example:{" "}
                        {BOT_EXAMPLES.map((example) => (
                          <button
                            key={example}
                            type="button"
                            className="admin-example-chip"
                            onClick={() => setValue(example)}
                          >
                            {example}
                          </button>
                        ))}
                      </>
                    )}
                  </p>

                  <label className="field">
                    <span>Reason (optional)</span>
                    <input
                      type="text"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Shown on the blocked page and in the log"
                      maxLength={200}
                    />
                  </label>

                  {formError ? (
                    <div className="form-error" role="alert">
                      <AlertCircle size={16} />
                      <span>{formError}</span>
                    </div>
                  ) : null}

                  <button type="submit" className="btn btn-primary" disabled={adding}>
                    {adding ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
                    Add rule
                  </button>
                </form>
              </section>

              <section className="panel admin-panel">
                <div className="admin-panel-head">
                  <div>
                    <p className="eyebrow">Active rules</p>
                    <h2>
                      Blocked values <span className="admin-count">{data.rules.length}</span>
                    </h2>
                  </div>
                </div>
                {data.rules.length === 0 ? (
                  <div className="admin-empty">
                    <div className="empty-icon">
                      <ShieldBan size={22} />
                    </div>
                    <h3>No rules yet.</h3>
                    <p>Add an IP address, email, account, or bot signature to close the door on it.</p>
                  </div>
                ) : (
                  <ul className="admin-rule-list">
                    {data.rules.map((rule) => (
                      <li key={rule.id} className="admin-rule-row">
                        <span className={`admin-kind kind-${rule.kind}`}>
                          {kindIcon(rule.kind)} {kindLabel(rule.kind)}
                        </span>
                        <div className="admin-rule-main">
                          <strong>{rule.kind === "user" && rule.label ? rule.label : rule.value}</strong>
                          {rule.kind === "user" && rule.label ? <code>{rule.value}</code> : null}
                          {rule.reason ? <p>{rule.reason}</p> : null}
                          <span>
                            Added by {rule.createdByName} · {formatAdminDateTime(rule.createdAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="admin-icon-btn danger"
                          title="Remove rule"
                          aria-label={`Remove rule for ${rule.value}`}
                          onClick={() => setRemoving(rule)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className="panel admin-panel admin-hits-panel">
              <div className="admin-panel-head">
                <div>
                  <p className="eyebrow">Live log</p>
                  <h2>
                    Blocked requests <span className="admin-count">{data.hits.length}</span>
                  </h2>
                </div>
                <span className="admin-panel-note">Newest first · last 60 shown</span>
              </div>
              {data.hits.length === 0 ? (
                <div className="admin-empty">
                  <h3>No blocked requests yet.</h3>
                  <p>When a blocked IP, bot, or account tries to get in, the request shows up here with its path and rule.</p>
                </div>
              ) : (
                <>
                <div className="admin-table-wrap admin-hits-wrap">
                  <table className="admin-table admin-hits-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Rule</th>
                        <th>Request</th>
                        <th>Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.hits.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((hit) => (
                        <tr key={hit.id}>
                          <td>
                            <span className="admin-nowrap">{formatAdminDateTime(hit.createdAt)}</span>
                          </td>
                          <td>
                            <span className={`admin-kind kind-${hit.kind}`}>
                              {kindIcon(hit.kind)} {kindLabel(hit.kind)}
                            </span>
                            <code className="admin-hit-value">{hit.kind === "bot" ? `UA: ${hit.value}` : hit.value}</code>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <code>
                                {hit.method} {hit.path}
                              </code>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{hit.ip}</strong>
                              <span className="admin-ua" title={hit.userAgent}>
                                {hit.userAgent || "No user agent"}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} total={data.hits.length} onChange={setPage} />
                </>
              )}
            </section>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={removing !== null}
        title="Remove this access rule?"
        eyebrow="Remove rule"
        confirmLabel="Remove rule"
        tone="primary"
        busy={removeBusy}
        onClose={() => {
          if (!removeBusy) setRemoving(null);
        }}
        onConfirm={() => void confirmRemove()}
      >
        {removing ? (
          <p>
            <strong>{removing.kind === "user" && removing.label ? `${removing.label} (${removing.value})` : removing.value}</strong> will be
            allowed through again as soon as you remove this {kindLabel(removing.kind).toLowerCase()} rule.
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
