"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ReceiptText, Search, Ticket } from "lucide-react";
import { AdminError, AdminLoading, AdminPageHead, formatAdminDate, formatAdminDateTime, methodLabel } from "@/components/admin/admin-ui";
import { money } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { AdminOrder, AdminTicket } from "@/lib/types";

type OrdersTab = "orders" | "tickets";
type TicketRow = { ticket: AdminTicket; order: AdminOrder };

export default function AdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<OrdersTab>("orders");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(40);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/orders", { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load orders."));
      const data = (await response.json()) as { orders: AdminOrder[] };
      setOrders(data.orders);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setLimit(tab === "orders" ? 40 : 50);
  }, [tab, query]);

  const tickets = useMemo<TicketRow[]>(
    () => orders.flatMap((order) => order.tickets.map((ticket) => ({ ticket, order }))),
    [orders],
  );

  const totals = useMemo(
    () =>
      orders.reduce(
        (acc, order) => ({
          subtotal: acc.subtotal + order.subtotalCents,
          fees: acc.fees + order.feeCents,
          total: acc.total + order.totalCents,
        }),
        { subtotal: 0, fees: 0, total: 0 },
      ),
    [orders],
  );

  const needle = query.trim().toLowerCase();

  const filteredOrders = useMemo(() => {
    if (!needle) return orders;
    return orders.filter((order) =>
      [
        order.reference,
        order.buyerName,
        order.buyerEmail,
        order.eventTitle,
        order.organizerName,
        ...order.tickets.map((ticket) => `${ticket.code} ${ticket.attendeeName} ${ticket.tierName}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [orders, needle]);

  const filteredTickets = useMemo(() => {
    if (!needle) return tickets;
    return tickets.filter(({ ticket, order }) =>
      [
        ticket.code,
        ticket.attendeeName,
        ticket.tierName,
        ticket.checkinBy,
        order.reference,
        order.buyerName,
        order.buyerEmail,
        order.eventTitle,
        order.organizerName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [tickets, needle]);

  return (
    <div className="admin-page">
      <div className="container">
        <AdminPageHead
          eyebrow="Orders & tickets"
          title={
            <>
              Every booking, <em>line by line.</em>
            </>
          }
          sub="Search orders or individual tickets by buyer, event, order reference, ticket code, or attendee."
        />

        <div className="admin-mini-row reveal">
          <div className="admin-mini">
            <span>
              <ReceiptText size={14} /> Orders
            </span>
            <strong>{orders.length.toLocaleString("en-US")}</strong>
            <small>Across {new Set(orders.map((order) => order.eventId)).size} events</small>
          </div>
          <div className="admin-mini">
            <span>
              <Ticket size={14} /> Tickets issued
            </span>
            <strong>{tickets.length.toLocaleString("en-US")}</strong>
            <small>{tickets.filter(({ ticket }) => ticket.checkedInAt).length} checked in</small>
          </div>
          <div className="admin-mini">
            <span>Ticket sales</span>
            <strong>{money(totals.subtotal)}</strong>
            <small>Before service fees · test payments</small>
          </div>
          <div className="admin-mini">
            <span>Service fees</span>
            <strong>{money(totals.fees)}</strong>
            <small>{money(totals.total)} collected in total</small>
          </div>
        </div>

        {error ? <AdminError message={error} onRetry={() => void load()} /> : null}
        {loading && orders.length === 0 ? <AdminLoading label="Loading orders and tickets…" /> : null}

        {!error && (orders.length > 0 || !loading) ? (
          <>
            <div className="admin-toolbar">
              <div className="wallet-tabs" role="tablist" aria-label="Show orders or tickets">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "orders"}
                  className={`wallet-tab ${tab === "orders" ? "active" : ""}`}
                  onClick={() => setTab("orders")}
                >
                  Orders <span>{orders.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "tickets"}
                  className={`wallet-tab ${tab === "tickets" ? "active" : ""}`}
                  onClick={() => setTab("tickets")}
                >
                  Tickets <span>{tickets.length}</span>
                </button>
              </div>
              <div className="attendee-search admin-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={tab === "orders" ? "Search reference, buyer, event, ticket code" : "Search ticket code, attendee, event, buyer"}
                  aria-label={tab === "orders" ? "Search orders" : "Search tickets"}
                />
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="empty-state reveal">
                <div className="empty-icon">
                  <ReceiptText size={25} />
                </div>
                <h3>No orders yet.</h3>
                <p>When someone completes checkout, the order and its tickets appear here.</p>
              </div>
            ) : tab === "orders" ? (
              filteredOrders.length === 0 ? (
                <div className="empty-state reveal">
                  <h3>No orders match “{query.trim()}”.</h3>
                  <p>Try an order reference, buyer email, event name, or ticket code.</p>
                  <button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>
                    Clear search
                  </button>
                </div>
              ) : (
                <>
                  <div className="admin-table-wrap reveal">
                    <table className="admin-table admin-orders-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Buyer</th>
                          <th>Event</th>
                          <th>Tickets</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.slice(0, limit).map((order) => {
                          const tierCounts = new Map<string, number>();
                          for (const ticket of order.tickets) {
                            tierCounts.set(ticket.tierName, (tierCounts.get(ticket.tierName) ?? 0) + 1);
                          }
                          return (
                            <tr key={order.id}>
                              <td>
                                <div className="admin-stack">
                                  <code>{order.reference}</code>
                                  <span>{formatAdminDateTime(order.createdAt)}</span>
                                </div>
                              </td>
                              <td>
                                <div className="admin-stack">
                                  <strong>{order.buyerName}</strong>
                                  <span>{order.buyerEmail}</span>
                                </div>
                              </td>
                              <td>
                                <div className="admin-stack">
                                  <strong>{order.eventTitle}</strong>
                                  <span>
                                    {formatAdminDate(order.eventStartsAt, order.eventTimezone)} · {order.organizerName}
                                  </span>
                                </div>
                              </td>
                              <td>
                                <div className="admin-ticket-chips">
                                  {[...tierCounts.entries()].map(([tierName, count]) => (
                                    <span key={tierName}>
                                      {count} × {tierName}
                                    </span>
                                  ))}
                                  <div className="admin-codes">
                                    {order.tickets.slice(0, 3).map((ticket) => (
                                      <code key={ticket.id}>{ticket.code}</code>
                                    ))}
                                    {order.tickets.length > 3 ? <small>+{order.tickets.length - 3} more</small> : null}
                                  </div>
                                </div>
                              </td>
                              <td>
                                <div className="admin-stack admin-money-cell">
                                  <strong>{money(order.totalCents)}</strong>
                                  <span>
                                    {money(order.subtotalCents)} + {money(order.feeCents)} fee
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {filteredOrders.length > limit ? (
                    <div className="attendees-more">
                      <button type="button" className="btn btn-secondary" onClick={() => setLimit((count) => count + 60)}>
                        Show more orders ({filteredOrders.length - limit} left)
                      </button>
                    </div>
                  ) : (
                    <p className="admin-footnote">
                      Showing {Math.min(limit, filteredOrders.length)} of {filteredOrders.length} order
                      {filteredOrders.length === 1 ? "" : "s"}
                      {needle ? " matching your search" : ""}.
                    </p>
                  )}
                </>
              )
            ) : filteredTickets.length === 0 ? (
              <div className="empty-state reveal">
                <h3>{tickets.length === 0 ? "No tickets issued yet." : `No tickets match “${query.trim()}”.`}</h3>
                <p>{tickets.length === 0 ? "Tickets appear here as soon as an order is paid." : "Try a ticket code, attendee name, event, or buyer email."}</p>
                {tickets.length > 0 ? (
                  <button type="button" className="btn btn-secondary" onClick={() => setQuery("")}>
                    Clear search
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <div className="admin-table-wrap reveal">
                  <table className="admin-table admin-tickets-table">
                    <thead>
                      <tr>
                        <th>Ticket</th>
                        <th>Attendee</th>
                        <th>Event</th>
                        <th>Value</th>
                        <th>Check-in</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTickets.slice(0, limit).map(({ ticket, order }) => (
                        <tr key={ticket.id}>
                          <td>
                            <div className="admin-stack">
                              <code>{ticket.code}</code>
                              <span>{ticket.tierName}</span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{ticket.attendeeName}</strong>
                              <span>{order.buyerEmail}</span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack">
                              <strong>{order.eventTitle}</strong>
                              <span>
                                Order {order.reference} · {formatAdminDate(order.eventStartsAt, order.eventTimezone)}
                              </span>
                            </div>
                          </td>
                          <td>
                            <div className="admin-stack admin-money-cell">
                              <strong>{money(ticket.priceCents)}</strong>
                              <span>{ticket.tierName}</span>
                            </div>
                          </td>
                          <td>
                            {ticket.checkedInAt ? (
                              <div className="admin-stack">
                                <span className="admin-pill ok">
                                  <Check size={12} /> In · {formatAdminDateTime(ticket.checkedInAt, order.eventTimezone)}
                                </span>
                                <span>
                                  {methodLabel(ticket.checkinMethod)} · {ticket.checkinBy}
                                </span>
                              </div>
                            ) : (
                              <span className="admin-pill draft">Not yet</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filteredTickets.length > limit ? (
                  <div className="attendees-more">
                    <button type="button" className="btn btn-secondary" onClick={() => setLimit((count) => count + 80)}>
                      Show more tickets ({filteredTickets.length - limit} left)
                    </button>
                  </div>
                ) : (
                  <p className="admin-footnote">
                    Showing {Math.min(limit, filteredTickets.length)} of {filteredTickets.length} ticket
                    {filteredTickets.length === 1 ? "" : "s"}
                    {needle ? " matching your search" : ""}.
                  </p>
                )}
              </>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
