"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  ReceiptText,
  ScanLine,
  ShieldBan,
  Ticket,
  Users,
} from "lucide-react";
import { AdminError, AdminLoading, AdminPageHead, formatAdminDateTime } from "@/components/admin/admin-ui";
import { money } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { AdminOverview as AdminOverviewData } from "@/lib/types";

export default function AdminOverview() {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load the overview."));
      setData((await response.json()) as AdminOverviewData);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load the overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const scanRate = data && data.totals.ticketCount > 0 ? Math.round((data.totals.checkedInCount / data.totals.ticketCount) * 100) : 0;
  const avgOrder = data && data.totals.orderCount > 0 ? Math.round(data.totals.grossCents / data.totals.orderCount) : 0;

  return (
    <div className="admin-page">
      <div className="container">
        <AdminPageHead
          eyebrow="Platform overview"
          title={
            <>
              The whole room, <em>in one view.</em>
            </>
          }
          sub="Sales, events, accounts, and door activity across Entry. Every number comes from live platform data."
          actions={
            <>
              <Link href="/admin/events" className="btn btn-secondary">
                <CalendarDays size={16} /> All events
              </Link>
              <Link href="/admin/access" className="btn btn-primary">
                <ShieldBan size={16} /> Access rules
              </Link>
            </>
          }
        />

        {error ? <AdminError message={error} onRetry={() => void load()} /> : null}
        {loading && !data ? <AdminLoading label="Counting tickets and sales…" /> : null}

        {data ? (
          <>
            <div className="stat-grid reveal">
              <div className="stat-card dark">
                <div className="stat-label">
                  <CircleDollarSign size={14} /> Gross ticket sales
                </div>
                <div className="stat-value">{money(data.totals.grossCents)}</div>
                <div className="stat-foot">
                  Includes {money(data.totals.feesCents)} in service fees · test payments
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <Ticket size={14} /> Tickets sold
                </div>
                <div className="stat-value">{data.totals.ticketCount.toLocaleString("en-US")}</div>
                <div className="stat-foot">
                  {data.totals.checkedInCount.toLocaleString("en-US")} checked in · {scanRate}% scanned
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <CalendarDays size={14} /> Events
                </div>
                <div className="stat-value">{data.totals.eventCount}</div>
                <div className="stat-foot">
                  {data.totals.liveEvents} on sale now · {data.totals.draftEvents} draft
                  {data.totals.draftEvents === 1 ? "" : "s"}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">
                  <Users size={14} /> Accounts
                </div>
                <div className="stat-value">{data.totals.accountCount}</div>
                <div className="stat-foot">
                  {data.totals.organizerCount} organizer{data.totals.organizerCount === 1 ? "" : "s"} · {data.totals.ruleCount} access rule
                  {data.totals.ruleCount === 1 ? "" : "s"}
                </div>
              </div>
            </div>

            <div className="admin-mini-row reveal">
              <div className="admin-mini">
                <span>
                  <ReceiptText size={14} /> Orders
                </span>
                <strong>{data.totals.orderCount.toLocaleString("en-US")}</strong>
                <small>Avg. {money(avgOrder)} per order</small>
              </div>
              <div className="admin-mini">
                <span>
                  <ScanLine size={14} /> Check-in rate
                </span>
                <strong>{scanRate}%</strong>
                <small>
                  {data.totals.checkedInCount} of {data.totals.ticketCount} tickets scanned
                </small>
              </div>
              <div className="admin-mini">
                <span>
                  <ShieldBan size={14} /> Blocked requests · 24h
                </span>
                <strong>{data.totals.hitCount24h.toLocaleString("en-US")}</strong>
                <small>{data.totals.hitCount.toLocaleString("en-US")} blocked since launch</small>
              </div>
              <div className="admin-mini">
                <span>Your current IP</span>
                <strong className="admin-mini-mono">{data.currentIp}</strong>
                <small>Blocked IPs and bot signatures stop before the app.</small>
              </div>
            </div>

            <div className="admin-columns">
              <section className="panel admin-panel reveal">
                <div className="admin-panel-head">
                  <div>
                    <p className="eyebrow">Latest activity</p>
                    <h2>Recent orders</h2>
                  </div>
                  <Link href="/admin/orders" className="admin-text-link">
                    View all <ArrowUpRight size={14} />
                  </Link>
                </div>
                {data.recentOrders.length === 0 ? (
                  <div className="admin-empty">
                    <h3>No orders yet.</h3>
                    <p>When someone books a ticket, the order appears here.</p>
                  </div>
                ) : (
                  <ul className="admin-order-list">
                    {data.recentOrders.map((order) => (
                      <li key={order.id} className="admin-order-row">
                        <div className="admin-order-main">
                          <strong>{order.buyerName}</strong>
                          <span>
                            {order.eventTitle} · {order.tickets.length} ticket{order.tickets.length === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="admin-order-side">
                          <code>{order.reference}</code>
                          <span>{formatAdminDateTime(order.createdAt)}</span>
                        </div>
                        <strong className="admin-order-total">{money(order.totalCents)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="panel admin-panel reveal">
                <div className="admin-panel-head">
                  <div>
                    <p className="eyebrow">Where the money is</p>
                    <h2>Top events by sales</h2>
                  </div>
                  <Link href="/admin/events" className="admin-text-link">
                    All events <ArrowUpRight size={14} />
                  </Link>
                </div>
                {data.topEvents.length === 0 ? (
                  <div className="admin-empty">
                    <h3>No events yet.</h3>
                    <p>Events appear here as soon as an organizer creates one.</p>
                  </div>
                ) : (
                  <ul className="admin-top-list">
                    {data.topEvents.map((event, index) => {
                      const percent = event.capacity > 0 ? Math.min(100, Math.round((event.sold / event.capacity) * 100)) : 0;
                      return (
                        <li key={event.id} className="admin-top-row">
                          <span className="admin-rank">{String(index + 1).padStart(2, "0")}</span>
                          <div className="admin-thumb">
                            <Image src={event.coverUrl} alt="" fill sizes="44px" className="cover-img" />
                          </div>
                          <div className="admin-top-main">
                            <strong>{event.title}</strong>
                            <span>
                              {event.organizerName} · {event.sold}/{event.capacity} sold
                            </span>
                            <div className="progress" aria-hidden="true">
                              <span style={{ width: `${percent}%`, background: event.accent }} />
                            </div>
                          </div>
                          <strong className="admin-top-gross">{money(event.grossCents)}</strong>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <p className="admin-footnote">
              Checkout runs in test mode. No real cards are charged. Sales totals use paid test orders only.
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
