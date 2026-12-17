"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  LoaderCircle,
  Plus,
  ScanLine,
  Settings,
  Ticket,
} from "lucide-react";
import AuthGate from "@/components/auth-gate";
import Pagination, { PAGE_SIZE } from "@/components/pagination";
import { useAuth } from "@/components/auth-context";
import { formatShortDate, formatTime, money } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { OrganizerEvent } from "@/lib/types";

type OrgFilter = "all" | "live" | "drafts" | "past";

export default function OrganizeOverview() {
  const { user } = useAuth();
  const [events, setEvents] = useState<OrganizerEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<OrgFilter>("all");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    if (!user) {
      setEvents([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/organizer/events", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load your events."));
      const data = (await response.json()) as { events: OrganizerEvent[] };
      setEvents(data.events);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load your events.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => { setPage(1); }, [filter]);

  const stats = useMemo(() => {
    return events.reduce(
      (totals, event) => ({
        revenue: totals.revenue + event.grossCents,
        sold: totals.sold + event.sold,
        checkedIn: totals.checkedIn + event.checkedIn,
        live: totals.live + (!event.isPast && event.status === "published" ? 1 : 0),
      }),
      { revenue: 0, sold: 0, checkedIn: 0, live: 0 },
    );
  }, [events]);

  const counts = useMemo(
    () => ({
      all: events.length,
      live: events.filter((event) => !event.isPast && event.status === "published").length,
      drafts: events.filter((event) => event.status === "draft").length,
      past: events.filter((event) => event.isPast).length,
    }),
    [events],
  );

  const visible = useMemo(() => {
    return events.filter((event) => {
      if (filter === "live") return !event.isPast && event.status === "published";
      if (filter === "drafts") return event.status === "draft";
      if (filter === "past") return event.isPast;
      return true;
    });
  }, [events, filter]);

  if (!user) {
    return (
      <AuthGate
        icon={<CalendarDays size={26} />}
        eyebrow="Organizer studio"
        title={
          <>
            Put something <em>on.</em>
          </>
        }
        copy="Sign in to create events, watch ticket sales come in, and check guests in at the door from your phone."
      />
    );
  }

  const tabs: { key: OrgFilter; label: string }[] = [
    { key: "all", label: "All events" },
    { key: "live", label: "On sale" },
    { key: "drafts", label: "Drafts" },
    { key: "past", label: "Past" },
  ];

  return (
    <div className="org-page">
      <div className="container">
        <div className="page-head reveal">
          <div>
            <p className="eyebrow">Organizer studio</p>
            <h1 className="page-title">
              Your events, <em>at a glance.</em>
            </h1>
            <p className="page-sub">
              Sales, guests, and check-in for everything you host — all in one calm place.
            </p>
          </div>
          <div className="org-head-actions">
            <Link href="/organize/settings" className="btn btn-secondary btn-lg">
              <Settings size={17} /> Settings
            </Link>
            <Link href="/organize/new" className="btn btn-primary btn-lg">
              <Plus size={18} /> New event
            </Link>
          </div>
        </div>

        {error ? (
          <div className="panel-error" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : null}

        {loading && events.length === 0 ? (
          <div className="org-loading" aria-label="Loading organizer studio">
            <div className="skeleton-row">
              <LoaderCircle size={18} className="spin" /> Loading your events…
            </div>
          </div>
        ) : null}

        {!loading && !error ? (
          <>
            <div className="stat-grid reveal">
              <div className="stat-card dark">
                <div className="stat-label">Ticket sales</div>
                <div className="stat-value">{money(stats.revenue)}</div>
                <div className="stat-foot">Across {events.length} {events.length === 1 ? "event" : "events"}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <Ticket size={14} /> Tickets sold
                </div>
                <div className="stat-value">{stats.sold.toLocaleString("en-US")}</div>
                <div className="stat-foot">Every tier, every event</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <ScanLine size={14} /> Checked in
                </div>
                <div className="stat-value">{stats.checkedIn.toLocaleString("en-US")}</div>
                <div className="stat-foot">
                  {stats.sold > 0 ? `${Math.round((stats.checkedIn / stats.sold) * 100)}% of all tickets` : "No tickets sold yet"}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <CalendarDays size={14} /> On sale now
                </div>
                <div className="stat-value">{stats.live}</div>
                <div className="stat-foot">{counts.drafts} draft{counts.drafts === 1 ? "" : "s"} waiting</div>
              </div>
            </div>

            <div className="org-toolbar">
              <div className="wallet-tabs" role="tablist" aria-label="Filter events">
                {tabs.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === item.key}
                    className={`wallet-tab ${filter === item.key ? "active" : ""}`}
                    onClick={() => setFilter(item.key)}
                  >
                    {item.label} <span>{counts[item.key]}</span>
                  </button>
                ))}
              </div>
              <p className="wallet-count">Click an event to manage sales and check-in</p>
            </div>

            {events.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <CalendarDays size={26} />
                </div>
                <h3>Your first event starts here.</h3>
                <p>Set a date, add a few ticket types, and publish. It takes about three minutes.</p>
                <Link href="/organize/new" className="btn btn-primary">
                  <Plus size={17} /> Create an event
                </Link>
              </div>
            ) : visible.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <CalendarDays size={26} />
                </div>
                <h3>Nothing in this view.</h3>
                <p>Try another tab to see the rest of your events.</p>
                <button type="button" className="btn btn-secondary" onClick={() => setFilter("all")}>
                  Show all events
                </button>
              </div>
            ) : (
              <>
                <div className="org-list">
                {visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((event, index) => {
                  const percent = event.capacity > 0 ? Math.min(100, Math.round((event.sold / event.capacity) * 100)) : 0;
                  const statusLabel = event.isPast ? "Past" : event.status === "published" ? "On sale" : "Draft";
                  const statusClass = event.isPast ? "status-past" : event.status === "published" ? "status-live" : "status-draft";
                  return (
                    <Link
                      key={event.id}
                      href={`/organize/events/${event.id}`}
                      className="org-row reveal"
                      style={{ "--i": index } as CSSProperties}
                    >
                      <div className="org-thumb">
                        <Image src={event.coverUrl} alt="" fill sizes="76px" className="cover-img" />
                      </div>
                      <div className="org-title">
                        <span className={`org-status ${statusClass}`}>{statusLabel}</span>
                        <h3>{event.title}</h3>
                        <p className="org-row-meta">
                          {formatShortDate(event.startsAt, event.timezone)} · {formatTime(event.startsAt, event.timezone)}
                          <span className="dot-sep">·</span>
                          {event.venue}, {event.city}
                        </p>
                      </div>
                      <div className="org-progress-cell">
                        <div className="org-progress-top">
                          <span>
                            <strong>{event.sold}</strong> / {event.capacity} sold
                          </span>
                          <span>{percent}%</span>
                        </div>
                        <div className="progress" aria-hidden="true">
                          <span style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                      <div className="org-gross">
                        {money(event.grossCents)}
                        <small>ticket sales</small>
                      </div>
                      <span className="org-arrow" aria-hidden="true">
                        <ArrowUpRight size={18} />
                      </span>
                    </Link>
                  );
                })}
              </div>
              <Pagination page={page} total={visible.length} onChange={setPage} />
              </>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
