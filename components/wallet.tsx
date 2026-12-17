"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarPlus,
  Check,
  LoaderCircle,
  MapPin,
  QrCode,
  Ticket,
} from "lucide-react";
import QRCode from "qrcode";
import AuthGate from "@/components/auth-gate";
import { useAuth } from "@/components/auth-context";
import Modal from "@/components/modal";
import {
  formatDateParts,
  formatFullDate,
  formatShortDate,
  formatTime,
  initials,
  money,
} from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { EventSummary, WalletOrder, WalletTicket } from "@/lib/types";

type TicketView = { ticket: WalletTicket; event: EventSummary };
type WalletTab = "upcoming" | "past";

function QrTicket({ view, onClose }: { view: TicketView; onClose: () => void }) {
  const { ticket, event } = view;
  const [qr, setQr] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setQr("");
    setFailed(false);
    QRCode.toDataURL(`entry:${ticket.code}`, {
      width: 560,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#151513", light: "#FFFFFF" },
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [ticket.code]);

  return (
    <div className="qr-ticket">
      <p className="eyebrow">Your ticket</p>
      <h2>{event.title}</h2>
      <p className="qr-when">
        {formatFullDate(event.startsAt, event.timezone)} · {formatTime(event.startsAt, event.timezone)}
      </p>

      <div className="qr-box">
        {qr ? (
          // Data URL generated locally from the ticket code.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`QR code for ticket ${ticket.code}`} width={220} height={220} />
        ) : failed ? (
          <span className="qr-fallback">QR code unavailable — use the ticket code below.</span>
        ) : (
          <LoaderCircle size={26} className="spin" aria-label="Generating QR code" />
        )}
      </div>

      <code className="qr-code">{ticket.code}</code>

      <div className="qr-details">
        <div>
          <span>Guest</span>
          <strong>{ticket.attendeeName}</strong>
        </div>
        <div>
          <span>Ticket</span>
          <strong>{ticket.tierName}</strong>
        </div>
      </div>

      <p className="qr-venue">
        <MapPin size={14} /> {event.venue}, {event.city}
      </p>
      {ticket.checkedInAt ? (
        <span className="ticket-status used">
          <Check size={13} /> Checked in
        </span>
      ) : null}

      <div className="qr-actions">
        <a className="btn btn-secondary" href={`/api/tickets/${ticket.id}/calendar`} download>
          <CalendarPlus size={16} /> Add to calendar
        </a>
        <a className="btn btn-secondary" href={`/api/tickets/${ticket.id}/wallet`} download>
          Wallet pass
        </a>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </div>
      <p className="qr-note">Turn your screen brightness up. Door staff will scan this code.</p>
    </div>
  );
}

export default function Wallet() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<WalletOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<WalletTab>("upcoming");
  const [active, setActive] = useState<TicketView | null>(null);
  const [refundBusy, setRefundBusy] = useState<string | null>(null);
  const [transferBusy, setTransferBusy] = useState<string | null>(null);
  const [resaleBusy, setResaleBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setOrders([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/tickets", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load your tickets."));
      const data = (await response.json()) as { orders: WalletOrder[] };
      setOrders(data.orders);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load your tickets.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function requestRefund(orderId: string) {
    if (refundBusy) return;
    const reason = window.prompt("Reason for refund (optional)") ?? "";
    setRefundBusy(orderId);
    try {
      const response = await fetch(`/api/orders/${orderId}/refund-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not request a refund."));
      await load();
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Could not request a refund.");
    } finally {
      setRefundBusy(null);
    }
  }

  async function transferTicket(ticketId: string) {
    if (transferBusy) return;
    const toEmail = window.prompt("Transfer ticket to email:");
    if (!toEmail) return;
    setTransferBusy(ticketId);
    try {
      const response = await fetch(`/api/tickets/${ticketId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toEmail }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not transfer ticket."));
      await load();
      window.alert("Transfer requested.");
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Could not transfer ticket.");
    } finally {
      setTransferBusy(null);
    }
  }

  async function resellTicket(ticketId: string) {
    if (resaleBusy) return;
    const price = window.prompt("Resale price (major units):");
    if (!price) return;
    setResaleBusy(ticketId);
    try {
      const response = await fetch(`/api/tickets/${ticketId}/resale`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceCents: Math.round(Number(price) * 100) }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not list ticket."));
      await load();
      window.alert("Ticket listed for resale.");
    } catch (caught) {
      window.alert(caught instanceof Error ? caught.message : "Could not list ticket.");
    } finally {
      setResaleBusy(null);
    }
  }

  const upcoming = useMemo(
    () =>
      orders
        .filter((order) => new Date(order.event.endsAt).getTime() > Date.now())
        .sort((a, b) => new Date(a.event.startsAt).getTime() - new Date(b.event.startsAt).getTime()),
    [orders],
  );
  const past = useMemo(
    () =>
      orders
        .filter((order) => new Date(order.event.endsAt).getTime() <= Date.now())
        .sort((a, b) => new Date(b.event.startsAt).getTime() - new Date(a.event.startsAt).getTime()),
    [orders],
  );

  if (!user) {
    return (
      <AuthGate
        icon={<Ticket size={26} />}
        eyebrow="Your wallet"
        title={
          <>
            Your tickets <em>live here.</em>
          </>
        }
        copy="Sign in to see every ticket you have booked, show the QR code at the door, and add events to your calendar."
      />
    );
  }

  const visible = tab === "upcoming" ? upcoming : past;
  const totalTickets = visible.reduce((sum, order) => sum + order.tickets.length, 0);

  return (
    <div className="wallet-page">
      <div className="container">
        <div className="page-head reveal">
          <div>
            <p className="eyebrow">Your wallet</p>
            <h1 className="page-title">
              Tickets, <em>ready when you are.</em>
            </h1>
            <p className="page-sub">
              Hi {user.name.split(" ")[0]} — here is everything you have booked. Show a QR code at the
              door and you are in.
            </p>
          </div>
          <div className="wallet-account">
            <span className="avatar avatar-lg">{initials(user.name)}</span>
            <div>
              <strong>{user.name}</strong>
              <span>{user.email}</span>
            </div>
          </div>
        </div>

        <div className="wallet-toolbar">
          <div className="wallet-tabs" role="tablist" aria-label="Ticket groups">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "upcoming"}
              className={`wallet-tab ${tab === "upcoming" ? "active" : ""}`}
              onClick={() => setTab("upcoming")}
            >
              Upcoming <span>{upcoming.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "past"}
              className={`wallet-tab ${tab === "past" ? "active" : ""}`}
              onClick={() => setTab("past")}
            >
              Past <span>{past.length}</span>
            </button>
          </div>
          {!loading && !error ? (
            <p className="wallet-count">
              {totalTickets} {totalTickets === 1 ? "ticket" : "tickets"} across {visible.length}{" "}
              {visible.length === 1 ? "order" : "orders"}
            </p>
          ) : null}
        </div>

        {error ? (
          <div className="panel-error" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : null}

        {loading && orders.length === 0 ? (
          <div className="skeleton-list" aria-label="Loading tickets">
            <div className="skeleton-card" />
            <div className="skeleton-card" />
          </div>
        ) : null}

        {!loading && !error && visible.length === 0 ? (
          <div className="empty-state wallet-empty reveal">
            <div className="empty-icon">
              <Ticket size={26} />
            </div>
            <h3>{tab === "upcoming" ? "Nothing booked — yet." : "No past events."}</h3>
            <p>
              {tab === "upcoming"
                ? "Your next good night is a few clicks away. Browse what is coming up."
                : "Events you have been to will show up here, with their ticket history."}
            </p>
            {tab === "upcoming" ? (
              <Link href="/#events" className="btn btn-primary">
                Browse events <ArrowUpRight size={16} />
              </Link>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={() => setTab("upcoming")}>
                See upcoming tickets
              </button>
            )}
          </div>
        ) : null}

        {visible.length > 0 ? (
          <div className="wallet-list">
            {visible.map((order, index) => {
              const { event } = order;
              const date = formatDateParts(event.startsAt, event.timezone);
              const isPast = tab === "past";
              return (
                <article key={order.id} className="wallet-order reveal" style={{ "--i": index } as CSSProperties}>
                  <div className="wallet-order-head">
                    <div className="wallet-date">
                      <span>{date.month}</span>
                      <strong>{date.day}</strong>
                    </div>
                    <div className="wallet-event">
                      <p className="eyebrow">{event.category}</p>
                      <h3>
                        <Link href={`/events/${event.slug}`}>{event.title}</Link>
                      </h3>
                      <p className="wallet-meta">
                        <MapPin size={14} aria-hidden="true" />
                        {event.venue}, {event.city}
                        <span className="dot-sep">·</span>
                        {formatShortDate(event.startsAt, event.timezone)} at{" "}
                        {formatTime(event.startsAt, event.timezone)}
                      </p>
                    </div>
                    <Link href={`/events/${event.slug}`} className="btn btn-secondary btn-sm wallet-event-link">
                      Event page <ArrowUpRight size={15} />
                    </Link>
                  </div>

                  <div className="wallet-tickets">
                    {order.tickets.map((ticket) => {
                      const statusLabel = ticket.checkedInAt
                        ? "Checked in"
                        : isPast
                          ? "Not scanned"
                          : "Ready to scan";
                      return (
                        <div key={ticket.id} className="wallet-ticket">
                          <div className="wallet-ticket-main">
                            <div className="wallet-ticket-top">
                              <span className="tier-chip">{ticket.tierName}</span>
                              <strong>{ticket.attendeeName}</strong>
                              <span
                                className={`ticket-status ${
                                  ticket.checkedInAt ? "used" : isPast ? "missed" : ""
                                }`}
                              >
                                {ticket.checkedInAt ? <Check size={13} /> : null}
                                {statusLabel}
                              </span>
                            </div>
                            <code className="wallet-code">{ticket.code}</code>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm qr-open-btn"
                            onClick={() => setActive({ ticket, event })}
                          >
                            <QrCode size={16} /> Show QR
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void transferTicket(ticket.id)}
                            disabled={transferBusy === ticket.id}
                          >
                            Transfer
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void resellTicket(ticket.id)}
                            disabled={resaleBusy === ticket.id}
                          >
                            Resell
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="wallet-order-foot">
                    <span>Order {order.reference}</span>
                    <span>
                      {order.tickets.length} {order.tickets.length === 1 ? "ticket" : "tickets"} ·{" "}
                      {money(order.totalCents)} total
                    </span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void requestRefund(order.id)}
                      disabled={refundBusy === order.id}
                    >
                      {refundBusy === order.id ? "Requesting…" : "Request refund"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </div>

      <Modal open={active !== null} onClose={() => setActive(null)} title="Ticket QR code" size="sm">
        {active ? <QrTicket view={active} onClose={() => setActive(null)} /> : null}
      </Modal>
    </div>
  );
}
