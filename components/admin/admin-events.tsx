"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  Eye,
  EyeOff,
  LoaderCircle,
  Pause,
  Play,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import { AdminError, AdminLoading, AdminPageHead, ConfirmDialog } from "@/components/admin/admin-ui";
import Pagination, { PAGE_SIZE } from "@/components/pagination";
import { formatShortDate, formatTime, money } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { AdminEvent } from "@/lib/types";

type EventFilter = "all" | "live" | "drafts" | "paused" | "past";

export default function AdminEvents({ initialOrganizer = "" }: { initialOrganizer?: string }) {
  const { toast } = useAuth();
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<EventFilter>("all");
  const [page, setPage] = useState(1);
  const [organizerId, setOrganizerId] = useState(initialOrganizer);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminEvent | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/events", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load events."));
      const data = (await response.json()) as { events: AdminEvent[] };
      setEvents(data.events);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const scoped = useMemo(
    () => events.filter((event) => !organizerId || event.organizerId === organizerId),
    [events, organizerId],
  );

  const organizerName = useMemo(() => {
    if (!organizerId) return "";
    return events.find((event) => event.organizerId === organizerId)?.organizerName ?? "";
  }, [events, organizerId]);

  const counts = useMemo(
    () => ({
      all: scoped.length,
      live: scoped.filter((event) => !event.isPast && event.status === "published" && !event.salesPaused).length,
      drafts: scoped.filter((event) => event.status === "draft").length,
      paused: scoped.filter((event) => !event.isPast && event.status === "published" && event.salesPaused).length,
      past: scoped.filter((event) => event.isPast).length,
    }),
    [scoped],
  );

  useEffect(() => { setPage(1); }, [filter, query, organizerId]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return scoped.filter((event) => {
      if (filter === "live" && (event.isPast || event.status !== "published" || event.salesPaused)) return false;
      if (filter === "drafts" && event.status !== "draft") return false;
      if (filter === "paused" && (event.isPast || event.status !== "published" || !event.salesPaused)) return false;
      if (filter === "past" && !event.isPast) return false;
      if (!needle) return true;
      return [event.title, event.category, event.organizerName, event.organizerEmail, event.venue, event.city, event.slug]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [scoped, filter, query]);

  const tabs: { key: EventFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "live", label: "On sale" },
    { key: "paused", label: "Paused" },
    { key: "drafts", label: "Drafts" },
    { key: "past", label: "Past" },
  ];

  async function patchEvent(event: AdminEvent, body: { status?: "draft" | "published"; salesPaused?: boolean }, message: string) {
    if (rowBusy) return;
    setRowBusy(event.id);
    try {
      const response = await fetch(`/api/admin/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not update this event."));
      const data = (await response.json()) as { event: AdminEvent };
      setEvents((current) => current.map((item) => (item.id === event.id ? data.event : item)));
      toast(message, "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not update this event.", "error");
    } finally {
      setRowBusy(null);
    }
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const response = await fetch(`/api/admin/events/${deleting.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not delete this event."));
      const data = (await response.json()) as { ordersRemoved: number; ticketsRemoved: number };
      setEvents((current) => current.filter((item) => item.id !== deleting.id));
      toast(`“${deleting.title}” was deleted with ${data.ordersRemoved} orders and ${data.ticketsRemoved} tickets.`, "success");
      setDeleting(null);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not delete this event.", "error");
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="admin-page">
      <div className="container">
        <AdminPageHead
          eyebrow="Events"
          title={
            <>
              Every event, <em>every host.</em>
            </>
          }
          sub="See sales and status across the platform. Unpublish, pause sales, or remove an event completely."
        />

        {error ? <AdminError message={error} onRetry={() => void load()} /> : null}
        {loading && events.length === 0 ? <AdminLoading label="Loading events…" /> : null}

        {!error && (events.length > 0 || !loading) ? (
          <>
            {organizerId ? (
              <div className="admin-filter-banner">
                <span>
                  Showing events by <strong>{organizerName || "this organizer"}</strong>
                </span>
                <button type="button" className="admin-chip-btn" onClick={() => setOrganizerId("")}>
                  <X size={14} /> Clear organizer filter
                </button>
              </div>
            ) : null}

            <div className="admin-toolbar">
              <div className="wallet-tabs" role="tablist" aria-label="Filter events">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.key}
                    className={`wallet-tab ${filter === tab.key ? "active" : ""}`}
                    onClick={() => setFilter(tab.key)}
                  >
                    {tab.label} <span>{counts[tab.key]}</span>
                  </button>
                ))}
              </div>
              <div className="attendee-search admin-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search events, organizers, venues"
                  aria-label="Search events"
                />
              </div>
            </div>

            {visible.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <CalendarDays size={25} />
                </div>
                <h3>{events.length === 0 ? "No events on the platform yet." : "No events match this view."}</h3>
                <p>
                  {events.length === 0
                    ? "When an organizer publishes an event, it appears here with sales and door totals."
                    : "Try another tab, another search, or clear the organizer filter."}
                </p>
                {events.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                      setOrganizerId("");
                    }}
                  >
                    Clear all filters
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="admin-table-wrap reveal">
                <table className="admin-table admin-events-table">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Organizer</th>
                      <th>When</th>
                      <th>Sales</th>
                      <th>Status</th>
                      <th className="admin-th-actions">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((event) => {
                      const percent = event.capacity > 0 ? Math.min(100, Math.round((event.sold / event.capacity) * 100)) : 0;
                      const statusLabel = event.isPast
                        ? "Past"
                        : event.status !== "published"
                          ? "Draft"
                          : event.salesPaused
                            ? "Sales paused"
                            : "On sale";
                      const statusClass = event.isPast
                        ? "past"
                        : event.status !== "published"
                          ? "draft"
                          : event.salesPaused
                            ? "paused"
                            : "ok";
                      const busy = rowBusy === event.id;
                      return (
                        <tr key={event.id}>
                          <td>
                            <div className="admin-event-cell">
                              <div className="admin-thumb">
                                <Image src={event.coverUrl} alt="" fill sizes="46px" className="cover-img" />
                              </div>
                              <div>
                                <strong>{event.title}</strong>
                                <span>
                                  {event.category} · {event.venue}, {event.city}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{event.organizerName}</strong>
                              <span>{event.organizerEmail}</span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{formatShortDate(event.startsAt, event.timezone)}</strong>
                              <span>
                                {formatTime(event.startsAt, event.timezone)} · {event.timezone.replace("America/", "")}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-sales-cell">
                              <div>
                                <strong>{money(event.grossCents)}</strong>
                                <span>
                                  {event.sold}/{event.capacity} sold · {event.checkedIn} in
                                </span>
                              </div>
                              <div className="progress" aria-hidden="true">
                                <span style={{ width: `${percent}%`, background: event.accent }} />
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`admin-pill ${statusClass}`}>{statusLabel}</span>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              {event.status === "published" ? (
                                <Link
                                  href={`/events/${event.slug}`}
                                  className="admin-icon-btn"
                                  target="_blank"
                                  rel="noreferrer"
                                  title="View public page"
                                  aria-label={`View public page for ${event.title}`}
                                >
                                  <Eye size={15} />
                                </Link>
                              ) : null}
                              <button
                                type="button"
                                className="admin-icon-btn"
                                title={event.status === "published" ? "Unpublish event" : "Publish event"}
                                aria-label={event.status === "published" ? `Unpublish ${event.title}` : `Publish ${event.title}`}
                                disabled={busy}
                                onClick={() =>
                                  void patchEvent(
                                    event,
                                    { status: event.status === "published" ? "draft" : "published" },
                                    event.status === "published" ? `“${event.title}” is now a draft.` : `“${event.title}” is published.`,
                                  )
                                }
                              >
                                {busy ? <LoaderCircle size={15} className="spin" /> : event.status === "published" ? <EyeOff size={15} /> : <Eye size={15} />}
                              </button>
                              {!event.isPast && event.status === "published" ? (
                                <button
                                  type="button"
                                  className="admin-icon-btn"
                                  title={event.salesPaused ? "Resume ticket sales" : "Pause ticket sales"}
                                  aria-label={event.salesPaused ? `Resume sales for ${event.title}` : `Pause sales for ${event.title}`}
                                  disabled={busy}
                                  onClick={() =>
                                    void patchEvent(
                                      event,
                                      { salesPaused: !event.salesPaused },
                                      event.salesPaused ? `Sales resumed for “${event.title}”.` : `Sales paused for “${event.title}”.`,
                                    )
                                  }
                                >
                                  {event.salesPaused ? <Play size={15} /> : <Pause size={15} />}
                                </button>
                              ) : null}
                              <button
                                type="button"
                                className="admin-icon-btn danger"
                                title="Delete event"
                                aria-label={`Delete ${event.title}`}
                                onClick={() => setDeleting(event)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <p className="admin-footnote">
              Showing {Math.min(page * PAGE_SIZE, visible.length)} of {visible.length} event{visible.length === 1 ? "" : "s"}. Deleting an event also removes its orders,
              tickets, check-in records, and scanner devices.
            </p>
            <Pagination page={page} total={visible.length} onChange={setPage} />
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete “${deleting.title}”?` : "Delete event?"}
        eyebrow="Delete event"
        confirmLabel="Delete event"
        busy={deleteBusy}
        onClose={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      >
        {deleting ? (
          <>
            <p>
              This removes the event, <strong>{deleting.orderCount}</strong> order{deleting.orderCount === 1 ? "" : "s"}, and{" "}
              <strong>{deleting.sold}</strong> ticket{deleting.sold === 1 ? "" : "s"} from the platform. Ticket codes stop working at once.
            </p>
            <p className="confirm-warning">
              <AlertTriangle size={15} /> This cannot be undone.
            </p>
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
