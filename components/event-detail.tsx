"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Lock,
  MapPin,
  Minus,
  Plus,
} from "lucide-react";
import CheckoutModal, { type CheckoutLine } from "@/components/checkout-modal";
import EventCard from "@/components/event-card";
import VenueWeather from "@/components/venue-weather";
import {
  MAX_TICKETS_PER_ORDER,
  cityLine,
  feeFor,
  formatFullDate,
  formatTime,
  formatTimeRange,
  initials,
  money,
  splitParagraphs,
} from "@/lib/format";
import type { EventDetail as EventDetailType, EventSummary, TicketTier } from "@/lib/types";

type EventDetailProps = {
  event: EventDetailType;
  related: EventSummary[];
};

export default function EventDetail({ event, related }: EventDetailProps) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const totalTickets = Object.values(quantities).reduce((sum, value) => sum + value, 0);
  const subtotal = event.tiers.reduce((sum, tier) => sum + tier.priceCents * (quantities[tier.id] ?? 0), 0);
  const fee = feeFor(subtotal);
  const total = subtotal + fee;
  const lines: CheckoutLine[] = event.tiers
    .filter((tier) => (quantities[tier.id] ?? 0) > 0)
    .map((tier) => ({ tier, quantity: quantities[tier.id] ?? 0 }));

  const soldOut = event.soldOut || event.remaining <= 0;
  const isPast = event.isPast;
  const salesPaused = Boolean(event.salesPaused);
  const canBuy = !isPast && !soldOut && !salesPaused;
  const atLimit = totalTickets >= MAX_TICKETS_PER_ORDER;
  const paragraphs = splitParagraphs(event.description);

  function changeQuantity(tier: TicketTier, delta: number) {
    setQuantities((current) => {
      const existing = current[tier.id] ?? 0;
      const otherCount = Object.entries(current).reduce(
        (sum, [key, value]) => (key === tier.id ? sum : sum + value),
        0,
      );
      let next = existing + delta;
      if (next < 0) next = 0;
      if (next > tier.remaining) next = tier.remaining;
      if (otherCount + next > MAX_TICKETS_PER_ORDER) next = Math.max(0, MAX_TICKETS_PER_ORDER - otherCount);
      const updated = { ...current, [tier.id]: next };
      if (next === 0) delete updated[tier.id];
      return updated;
    });
  }

  function handleOrderComplete() {
    setQuantities({});
    router.refresh();
  }

  return (
    <article className={`event-page ${canBuy && totalTickets > 0 ? "has-bar" : ""}`}>
      <div className="container">
        <div className="event-topline reveal">
          <Link href="/#events" className="crumb">
            <ArrowLeft size={15} /> All events
          </Link>
          <span className="top-cat">
            <i style={{ background: event.accent }} />
            {event.category}
          </span>
        </div>

        <header className="event-headline">
          <div className="event-headline-main">
            <p className="eyebrow reveal">Presented by {event.organizerName}</p>
            <h1 className="event-title reveal" style={{ "--i": 1 } as CSSProperties}>
              {event.title}
            </h1>
            <p className="event-tagline reveal" style={{ "--i": 2 } as CSSProperties}>
              {event.tagline}
            </p>
          </div>

          <div className="event-head-meta reveal" style={{ "--i": 2 } as CSSProperties}>
            <div className="head-meta-item">
              <CalendarDays size={18} aria-hidden="true" />
              <div>
                <span>Date</span>
                <strong>{formatFullDate(event.startsAt, event.timezone)}</strong>
              </div>
            </div>
            <div className="head-meta-item">
              <Clock size={18} aria-hidden="true" />
              <div>
                <span>Time</span>
                <strong>{formatTimeRange(event.startsAt, event.endsAt, event.timezone)}</strong>
                {event.doorsAt ? <small>Doors open at {formatTime(event.doorsAt, event.timezone)}</small> : null}
              </div>
            </div>
            <div className="head-meta-item">
              <MapPin size={18} aria-hidden="true" />
              <div>
                <span>Venue</span>
                <strong>{event.venue}</strong>
                <small>
                  {event.address}, {cityLine(event.city, event.state)}
                </small>
              </div>
            </div>
          </div>
        </header>

        <div className="event-layout">
          <div className="event-poster reveal" style={{ "--i": 2 } as CSSProperties}>
            <Image
              src={event.coverUrl}
              alt={`${event.title} cover image`}
              fill
              priority
              sizes="(max-width: 960px) 100vw, 62vw"
              className="cover-img"
            />
            {isPast ? (
              <span className="poster-status">Event ended</span>
            ) : (
              <span className="poster-status live">
                <span /> On sale
              </span>
            )}
          </div>

          <div className="event-main">
            <section className="event-about">
              <p className="eyebrow">The story</p>
              <h2>About this event</h2>
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </section>

            {event.lineup.length > 0 ? (
              <section className="lineup">
                <p className="eyebrow">The details</p>
                <h2>What&apos;s on</h2>
                <ul className="lineup-list">
                  {event.lineup.map((item, index) => (
                    <li key={`${item}-${index}`}>
                      <span>{String(index + 1).padStart(2, "0")}</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="venue-card">
              <div className="venue-icon">
                <MapPin size={19} />
              </div>
              <div>
                <h3>{event.venue}</h3>
                <p>
                  {event.address}
                  <br />
                  {cityLine(event.city, event.state)}
                </p>
              </div>
              <div className="venue-note">
                Doors
                <br />
                {formatTime(event.doorsAt ?? event.startsAt, event.timezone)}
              </div>
              <VenueWeather city={event.city} state={event.state} />
              <a className="btn btn-secondary btn-sm" href={`/api/events/${event.id}/calendar.ics`} style={{ marginTop: 12 }}>
                Add to calendar
              </a>
            </section>
          </div>

          <aside className="ticket-panel-wrap" id="tickets" aria-label="Tickets">
            <div className="ticket-panel">
              <div className="ticket-panel-head">
                <div>
                  <p className="eyebrow">Tickets</p>
                  <h2>Pick your spot</h2>
                </div>
                <span className={`live-pill ${canBuy ? "" : "out"}`}>
                  {isPast ? "Ended" : soldOut ? "Sold out" : salesPaused ? "Sales paused" : `${event.remaining} left`}
                </span>
              </div>

              <div className="tier-list">
                {event.tiers.map((tier) => {
                  const quantity = quantities[tier.id] ?? 0;
                  const out = tier.remaining <= 0;
                  const canIncrement = !out && quantity < tier.remaining && !atLimit;
                  const low = !out && tier.remaining <= 10;
                  return (
                    <div
                      key={tier.id}
                      className={`tier-row ${quantity > 0 ? "active" : ""} ${out ? "out" : ""}`}
                    >
                      <div className="tier-head">
                        <h3>{tier.name}</h3>
                        <span className="tier-price">
                          {tier.priceCents === 0 ? "Free" : money(tier.priceCents)}
                        </span>
                        {tier.bundleSize > 1 ? <span className="tier-bundle">Bundle of {tier.bundleSize}</span> : null}
                      </div>
                      {tier.description ? <p className="tier-desc">{tier.description}</p> : null}
                      <div className="tier-bottom">
                        <span className={`tier-status ${out ? "out" : low ? "low" : ""}`}>
                          {out ? "Sold out" : low ? `Only ${tier.remaining} left` : `${tier.remaining} available`}
                        </span>
                        {out || isPast || salesPaused ? null : (
                          <div className="stepper" role="group" aria-label={`${tier.name} quantity`}>
                            <button
                              type="button"
                              onClick={() => changeQuantity(tier, -1)}
                              disabled={quantity <= 0}
                              aria-label={`Remove one ${tier.name}`}
                            >
                              <Minus size={15} />
                            </button>
                            <span aria-live="polite">{quantity}</span>
                            <button
                              type="button"
                              onClick={() => changeQuantity(tier, 1)}
                              disabled={!canIncrement}
                              aria-label={`Add one ${tier.name}`}
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalTickets > 0 && !isPast && !salesPaused ? (
                <div className="order-summary">
                  <div className="summary-row">
                    <span>
                      Subtotal · {totalTickets} {totalTickets === 1 ? "ticket" : "tickets"}
                    </span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div className="summary-row">
                    <span>Service fee (5%)</span>
                    <span>{money(fee)}</span>
                  </div>
                  <div className="summary-row total">
                    <span>Total</span>
                    <span>{money(total)}</span>
                  </div>
                </div>
              ) : null}

              {atLimit && canBuy ? (
                <p className="limit-note">Limit of {MAX_TICKETS_PER_ORDER} tickets per order reached.</p>
              ) : null}

              <button
                type="button"
                className="btn btn-primary btn-lg btn-block ticket-cta"
                disabled={!canBuy || totalTickets === 0}
                onClick={() => setCheckoutOpen(true)}
              >
                {isPast ? (
                  "This event has ended"
                ) : soldOut ? (
                  "Sold out"
                ) : salesPaused ? (
                  "Sales are paused"
                ) : totalTickets === 0 ? (
                  "Choose tickets above"
                ) : (
                  <>
                    Get tickets · {money(total)} <ArrowRight size={18} />
                  </>
                )}
              </button>

              <p className="panel-note">
                {isPast ? (
                  "Ticket sales for this event are closed."
                ) : soldOut ? (
                  "Every ticket has found a home. Check back for the next one."
                ) : salesPaused ? (
                  "The organizer has paused ticket sales. Check back soon."
                ) : (
                  <>
                    <Lock size={13} /> Secure checkout · Instant mobile tickets
                  </>
                )}
              </p>

              <ul className="perks">
                <li>
                  <Check size={15} /> Instant tickets in your wallet
                </li>
                <li>
                  <Check size={15} /> Add the date to your calendar
                </li>
                <li>
                  <Check size={15} /> QR check-in at the door
                </li>
              </ul>

              <div className="host-row">
                <span className="host-avatar">{initials(event.organizerName)}</span>
                <div>
                  <span>Hosted by</span>
                  <strong>{event.organizerName}</strong>
                </div>
              </div>
              {event.organizerBio ? <p className="host-bio">{event.organizerBio}</p> : null}
            </div>
          </aside>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="section related-section">
          <div className="container">
            <div className="section-head">
              <div>
                <p className="eyebrow">Keep going</p>
                <h2 className="section-title">
                  More like <em>this</em>
                </h2>
              </div>
            </div>
            <div className="event-grid related-grid">
              {related.map((item, index) => (
                <EventCard key={item.id} event={item} index={index} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {canBuy && totalTickets > 0 ? (
        <div className="mobile-checkout-bar">
          <div>
            <span>
              {totalTickets} {totalTickets === 1 ? "ticket" : "tickets"} · incl. fees
            </span>
            <strong>{money(total)}</strong>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setCheckoutOpen(true)}>
            Checkout <ArrowRight size={16} />
          </button>
        </div>
      ) : null}

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        event={event}
        lines={lines}
        onOrderComplete={handleOrderComplete}
      />
    </article>
  );
}
