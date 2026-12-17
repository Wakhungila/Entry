"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  LoaderCircle,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import {
  AdminError,
  AdminLoading,
  AdminPageHead,
  BlockDialog,
  ConfirmDialog,
  formatAdminDate,
  roleLabel,
} from "@/components/admin/admin-ui";
import { initials, money } from "@/lib/format";
import Pagination, { PAGE_SIZE } from "@/components/pagination";
import { errorMessage } from "@/lib/http";
import type { AdminAccount, AdminAccounts, UserRole } from "@/lib/types";

type AccountTab = "people" | "organizers";

export default function AdminAccountsPage() {
  const { user: currentUser, toast } = useAuth();
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<AccountTab>("people");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [roleBusy, setRoleBusy] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<AdminAccount | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [unblockBusy, setUnblockBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/accounts", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load accounts."));
      const data = (await response.json()) as AdminAccounts;
      setAccounts(data.accounts);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [tab, query]);

  const adminCount = accounts.filter((account) => account.role === "admin").length;
  const organizers = useMemo(() => accounts.filter((account) => account.role === "organizer"), [accounts]);

  const people = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return accounts;
    return accounts.filter((account) =>
      [account.name, account.email, account.role, account.orgName, account.contactEmail].join(" ").toLowerCase().includes(needle),
    );
  }, [accounts, query]);

  const visibleOrganizers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return organizers;
    return organizers.filter((account) =>
      [account.orgName, account.name, account.email, account.contactEmail, account.contactPhone, account.website]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [organizers, query]);

  async function changeRole(account: AdminAccount, role: UserRole) {
    if (roleBusy) return;
    setRoleBusy(account.id);
    try {
      const response = await fetch(`/api/admin/accounts/${account.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not change this role."));
      const data = (await response.json()) as { account: AdminAccount };
      setAccounts((current) => current.map((item) => (item.id === account.id ? data.account : item)));
      toast(`${account.name} is now ${role === "admin" ? "an admin" : role === "organizer" ? "an organizer" : "an attendee"}.`, "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not change this role.", "error");
    } finally {
      setRoleBusy(null);
    }
  }

  async function confirmBlock(reason: string) {
    if (!blockTarget || blockBusy) return;
    setBlockBusy(true);
    try {
      const response = await fetch("/api/admin/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "user", value: blockTarget.id, reason }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not block this account."));
      toast(`${blockTarget.name} is blocked and signed out.`, "success");
      setBlockTarget(null);
      await load();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not block this account.", "error");
    } finally {
      setBlockBusy(false);
    }
  }

  async function unblock(account: AdminAccount) {
    if (!account.blockId || unblockBusy) return;
    setUnblockBusy(account.id);
    try {
      const response = await fetch(`/api/admin/access/${account.blockId}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not unblock this account."));
      toast(`${account.name} can sign in again.`, "success");
      await load();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not unblock this account.", "error");
    } finally {
      setUnblockBusy(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const response = await fetch(`/api/admin/accounts/${deleteTarget.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not delete this account."));
      const data = (await response.json()) as { name: string; eventsRemoved: number; ordersRemoved: number };
      setAccounts((current) => current.filter((item) => item.id !== deleteTarget.id));
      toast(
        data.eventsRemoved > 0
          ? `${data.name} was deleted with ${data.eventsRemoved} event${data.eventsRemoved === 1 ? "" : "s"}.`
          : `${data.name} was deleted.`,
        "success",
      );
      setDeleteTarget(null);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not delete this account.", "error");
    } finally {
      setDeleteBusy(false);
    }
  }

  function blockButton(account: AdminAccount) {
    const isSelf = account.id === currentUser?.id;
    const protectedAdmin = account.role === "admin" && !isSelf;
    if (account.blockId) {
      return (
        <button
          type="button"
          className="btn btn-secondary btn-xs"
          onClick={() => void unblock(account)}
          disabled={unblockBusy === account.id}
        >
          {unblockBusy === account.id ? <LoaderCircle size={13} className="spin" /> : <ShieldCheck size={13} />} Unblock
        </button>
      );
    }
    return (
      <button
        type="button"
        className="btn btn-secondary btn-xs admin-btn-block"
        onClick={() => setBlockTarget(account)}
        disabled={isSelf || protectedAdmin}
        title={isSelf ? "You cannot block yourself" : protectedAdmin ? "Admin accounts cannot be blocked" : "Block this account"}
      >
        <ShieldOff size={13} /> Block
      </button>
    );
  }

  function deleteButton(account: AdminAccount) {
    const isSelf = account.id === currentUser?.id;
    const protectedAdmin = account.role === "admin";
    return (
      <button
        type="button"
        className="admin-icon-btn danger"
        onClick={() => setDeleteTarget(account)}
        disabled={isSelf || protectedAdmin}
        title={isSelf ? "You cannot delete yourself" : protectedAdmin ? "Admin accounts cannot be deleted" : "Delete account"}
        aria-label={`Delete ${account.name}`}
      >
        <Trash2 size={15} />
      </button>
    );
  }

  return (
    <div className="admin-page">
      <div className="container">
        <AdminPageHead
          eyebrow="Accounts"
          title={
            <>
              The people <em>behind the doors.</em>
            </>
          }
          sub="Attendees, organizers, and admins in one list. Change a role, block an account, or remove it for good."
        />

        <div className="admin-mini-row reveal">
          <div className="admin-mini">
            <span>
              <Users size={14} /> All accounts
            </span>
            <strong>{accounts.length}</strong>
            <small>{accounts.filter((account) => account.role === "user").length} attendees</small>
          </div>
          <div className="admin-mini">
            <span>
              <CalendarDays size={14} /> Organizers
            </span>
            <strong>{organizers.length}</strong>
            <small>{organizers.reduce((sum, account) => sum + account.eventCount, 0)} events hosted</small>
          </div>
          <div className="admin-mini">
            <span>
              <ShieldCheck size={14} /> Admins
            </span>
            <strong>{adminCount}</strong>
            <small>Full access to the admin desk</small>
          </div>
          <div className="admin-mini">
            <span>
              <ShieldOff size={14} /> Blocked accounts
            </span>
            <strong>{accounts.filter((account) => account.blockId).length}</strong>
            <small>Counts user and email blocks</small>
          </div>
        </div>

        {error ? <AdminError message={error} onRetry={() => void load()} /> : null}
        {loading && accounts.length === 0 ? <AdminLoading label="Loading accounts…" /> : null}

        {!error && (accounts.length > 0 || !loading) ? (
          <>
            <div className="admin-toolbar">
              <div className="wallet-tabs" role="tablist" aria-label="Show people or organizers">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "people"}
                  className={`wallet-tab ${tab === "people" ? "active" : ""}`}
                  onClick={() => setTab("people")}
                >
                  People <span>{accounts.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "organizers"}
                  className={`wallet-tab ${tab === "organizers" ? "active" : ""}`}
                  onClick={() => setTab("organizers")}
                >
                  Organizers <span>{organizers.length}</span>
                </button>
              </div>
              <div className="attendee-search admin-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={tab === "people" ? "Search name, email, role" : "Search organization, contact, website"}
                  aria-label={tab === "people" ? "Search accounts" : "Search organizers"}
                />
              </div>
            </div>

            {tab === "people" ? (
              people.length === 0 ? (
                <div className="empty-state reveal">
                  <h3>No accounts match “{query.trim()}”.</h3>
                  <p>Try a name, email address, or role.</p>
                  <button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>
                    Clear search
                  </button>
                </div>
              ) : (
                <>
                <div className="admin-table-wrap reveal">
                  <table className="admin-table admin-accounts-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Role</th>
                        <th>Joined</th>
                        <th>Activity</th>
                        <th>Status</th>
                        <th className="admin-th-actions">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((account) => {
                        const isSelf = account.id === currentUser?.id;
                        const isAdmin = account.role === "admin";
                        return (
                          <tr key={account.id}>
                            <td>
                              <div className="admin-event-cell">
                                <span className="guest-avatar">{initials(account.name)}</span>
                                <div>
                                  <strong>
                                    {account.name}
                                    {isSelf ? <em className="admin-you">You</em> : null}
                                  </strong>
                                  <span>{account.email}</span>
                                </div>
                              </div>
                            </td>
                            <td>
                              <select
                                className="admin-role-select"
                                value={account.role}
                                aria-label={`Role for ${account.name}`}
                                disabled={
                                  isSelf ||
                                  roleBusy === account.id ||
                                  (account.id === currentUser?.id) ||
                                  (isAdmin && adminCount <= 1 && !isSelf)
                                }
                                title={
                                  isSelf
                                    ? "You cannot change your own role"
                                    : isAdmin && adminCount <= 1
                                      ? "At least one admin is required"
                                      : "Change role"
                                }
                                onChange={(event) => void changeRole(account, event.target.value as UserRole)}
                              >
                                <option value="user">Attendee</option>
                                <option value="organizer">Organizer</option>
                                <option value="admin">Admin</option>
                              </select>
                            </td>
                            <td>
                              <div className="admin-stack">
                                <span>{formatAdminDate(account.createdAt)}</span>
                              </div>
                            </td>
                            <td>
                              <div className="admin-stack">
                                {account.eventCount > 0 ? (
                                  <>
                                    <strong>
                                      {account.eventCount} event{account.eventCount === 1 ? "" : "s"} · {account.ticketCount} sold
                                    </strong>
                                    <span>
                                      {money(account.grossCents)} in sales · {account.checkedIn} checked in
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <strong>
                                      {account.orderCount} order{account.orderCount === 1 ? "" : "s"}
                                    </strong>
                                    <span>{money(account.spentCents)} spent on tickets</span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td>
                              {account.blockId ? (
                                <div className="admin-stack">
                                  <span className="admin-pill blocked">Blocked</span>
                                  {account.blockReason ? <span>{account.blockReason}</span> : null}
                                </div>
                              ) : (
                                <span className="admin-pill ok">Active</span>
                              )}
                            </td>
                            <td>
                              <div className="admin-row-actions">
                                {blockButton(account)}
                                {deleteButton(account)}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination page={page} total={people.length} onChange={setPage} />
                </>
              )
            ) : visibleOrganizers.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <UserRound size={25} />
                </div>
                <h3>{organizers.length === 0 ? "No organizer accounts yet." : "No organizers match your search."}</h3>
                <p>
                  {organizers.length === 0
                    ? "Anyone who creates an event becomes an organizer, and you can promote an account from the People tab."
                    : "Try another organization name, contact email, or website."}
                </p>
                {organizers.length > 0 ? (
                  <button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>
                    Clear search
                  </button>
                ) : null}
              </div>
            ) : (
              <>
              <div className="admin-table-wrap reveal">
                <table className="admin-table admin-organizers-table">
                  <thead>
                    <tr>
                      <th>Organization</th>
                      <th>Contact</th>
                      <th>Events</th>
                      <th>Sales</th>
                      <th>Status</th>
                      <th className="admin-th-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleOrganizers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((account) => (
                      <tr key={account.id}>
                        <td>
                          <div className="admin-event-cell">
                            <span className="guest-avatar">{initials(account.orgName || account.name)}</span>
                            <div>
                              <strong>{account.orgName || account.name}</strong>
                              <span>
                                {account.name} · {account.email}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="admin-stack">
                            <span>{account.contactEmail || account.email}</span>
                            <span>
                              {account.contactPhone || "No phone"}
                              {account.website ? (
                                <>
                                  {" · "}
                                  <a href={account.website} target="_blank" rel="noreferrer" className="admin-text-link">
                                    Website <ArrowUpRight size={12} />
                                  </a>
                                </>
                              ) : null}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="admin-stack">
                            <strong>{account.eventCount}</strong>
                            <span>hosted</span>
                          </div>
                        </td>
                        <td>
                          <div className="admin-stack">
                            <strong>{money(account.grossCents)}</strong>
                            <span>
                              {account.ticketCount} sold · {account.checkedIn} in
                            </span>
                          </div>
                        </td>
                        <td>{account.blockId ? <span className="admin-pill blocked">Blocked</span> : <span className="admin-pill ok">Active</span>}</td>
                        <td>
                          <div className="admin-row-actions">
                            <Link href={`/admin/events?organizer=${account.id}`} className="btn btn-secondary btn-xs">
                              <CalendarDays size={13} /> Events
                            </Link>
                            {blockButton(account)}
                            {deleteButton(account)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={page} total={visibleOrganizers.length} onChange={setPage} />
              </>
            )}

            <p className="admin-footnote">
              Blocking an account ends access at once and signs the person out. Deleting an organizer also removes their events, orders, and tickets.
            </p>
          </>
        ) : null}
      </div>

      <BlockDialog
        open={blockTarget !== null}
        title={blockTarget ? `Block ${blockTarget.name}?` : "Block account?"}
        description={
          blockTarget ? (
            <p>
              <strong>{blockTarget.email}</strong> will be signed out and cannot sign in, create events, or buy tickets until you unblock them.
              Existing tickets stay in the wallet but cannot be used to sign in.
            </p>
          ) : null
        }
        confirmLabel="Block account"
        busy={blockBusy}
        onConfirm={(reason) => void confirmBlock(reason)}
        onClose={() => {
          if (!blockBusy) setBlockTarget(null);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete ${deleteTarget.name}?` : "Delete account?"}
        eyebrow="Delete account"
        confirmLabel="Delete account"
        busy={deleteBusy}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
      >
        {deleteTarget ? (
          <>
            <p>
              <strong>{deleteTarget.email}</strong> will be removed from Entry.
              {deleteTarget.eventCount > 0 ? (
                <>
                  {" "}
                  Their <strong>{deleteTarget.eventCount}</strong> event{deleteTarget.eventCount === 1 ? "" : "s"} and{" "}
                  <strong>{deleteTarget.ticketCount}</strong> ticket{deleteTarget.ticketCount === 1 ? "" : "s"} will be deleted too.
                </>
              ) : (
                " Their orders stay in the platform records, without a linked account."
              )}
            </p>
            <p className="confirm-warning">This cannot be undone.</p>
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
