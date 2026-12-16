"use client";

import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  MapPin,
  Search,
  SearchX,
  X,
} from "lucide-react";
import EventCard from "@/components/event-card";
import {
  CATEGORIES,
  formatCountdown,
  formatDateParts,
  formatShortDate,
  money,
} from "@/lib/format";
import type { EventSummary } from "@/lib/types";

type WhenFilter = "any" | "week" | "month";
const ALL_CITIES = "All cities";

export default function Discover({ events }: { events: EventSummary[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [city, setCity] = useState(ALL_CITIES);
  const [when, setWhen] = useState<WhenFilter>("any");

  const cities = useMemo(
    () => Array.from(new Set(events.map((event) => event.city))).sort((a, b) => a.localeCompare(b)),
    [events],
  );
  const featured = useMemo(() => events.find((event) => event.featured) ?? events[0] ?? null, [events]);

  const isFiltering =
    query.trim() !== "" || category !== "All" || city !== ALL_CITIES || when !== "any";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const now = Date.now();
    const horizon =
      when === "week" ? now + 7 * 86_400_000 : when === "month" ? now + 31 * 86_400_000 : Infinity;

    return events.filter((event) => {
      if (category !== "All" && event.category !== category) return false;
      if (city !== ALL_CITIES && event.city !== city) return false;
      if (when !== "any" && new Date(event.startsAt).getTime() > horizon) return false;
      if (!needle) return true;
      const haystack = [
        event.title,
        event.tagline,
        event.venue,
        event.city,
        event.category,
        event.organizerName,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [events, query, category, city, when]);

  const visible = isFiltering ? filtered : filtered.filter((event) => event.id !== featured?.id);
  const totalShown = isFiltering ? filtered.length : events.length;

  function clearFilters() {
    setQuery("");
    setCategory("All");
    setCity(ALL_CITIES);
    setWhen("any");
  }

  function scrollToEvents() {
    document.getElementById("events")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    scrollToEvents();
  }

  const featureStyle = featured
    ? ({ "--accent": featured.accent } as CSSProperties)
    : undefined;
  const featureDate = featured ? formatDateParts(featured.startsAt, featured.timezone) : null;

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow reveal">New York City · Independent culture</p>
            <h1 className="hero-title reveal" style={{ "--i": 1 } as CSSProperties}>
              Good nights
              <br />
              <em>start here.</em>
            </h1>
            <p className="hero-lede reveal" style={{ "--i": 2 } as CSSProperties}>
              Small rooms, loud nights, long tables, and bright ideas. Find something worth leaving
              the house for — and have your ticket in under a minute.
            </p>

            <form className="hero-search reveal" style={{ "--i": 3 } as CSSProperties} onSubmit={handleSearchSubmit}>
              <div className="search-field">
                <Search size={19} aria-hidden="true" />
                <input
                  type="search"
                  data-hero-search
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search events, venues, or cities"
                  aria-label="Search events"
                  autoComplete="off"
                />
                {query ? (
                  <button type="button" className="search-clear" onClick={() => setQuery("")} aria-label="Clear search">
                    <X size={14} />
                  </button>
                ) : null}
              </div>
              <div className="search-city">
                <MapPin size={17} aria-hidden="true" />
                <span className="select-wrap">
                  <select value={city} onChange={(event) => setCity(event.target.value)} aria-label="Filter by city">
                    <option>{ALL_CITIES}</option>
                    {cities.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </span>
              </div>
              <button type="submit" className="btn btn-primary search-btn">
                Find events
                <ArrowRight size={17} />
              </button>
            </form>

            <div className="hero-points reveal" style={{ "--i": 4 } as CSSProperties}>
              <span>
                <Check size={15} /> Instant tickets
              </span>
              <span>
                <Check size={15} /> 5% fee, shown upfront
              </span>
              <span>
                <Check size={15} /> Free door check-in
              </span>
            </div>
          </div>

          <div className="hero-feature reveal" style={{ "--i": 2 } as CSSProperties}>
            {featured && featureDate ? (
              <>
                <Link href={`/events/${featured.slug}`} className="feature-card" style={featureStyle}>
                  <Image
                    src={featured.coverUrl}
                    alt=""
                    fill
                    priority
                    sizes="(max-width: 960px) 100vw, 46vw"
                    className="cover-img"
                  />
                  <div className="feature-shade" />
                  <div className="feature-top">
                    <span className="chip chip-pick">Editor&apos;s pick</span>
                    <span className="chip chip-glass">{featured.category}</span>
                  </div>
                  <div className="feature-body">
                    <p className="feature-kicker">
                      {formatCountdown(featured.startsAt)} · {formatShortDate(featured.startsAt, featured.timezone)} ·{" "}
                      {featured.city}
                    </p>
                    <h2>{featured.title}</h2>
                    <p className="feature-sub">{featured.tagline}</p>
                    <div className="feature-foot">
                      <span>
                        <MapPin size={15} />
                        {featured.venue}, {featured.city}
                      </span>
                      <span className="feature-arrow" aria-hidden="true">
                        <ArrowUpRight size={21} />
                      </span>
                    </div>
                  </div>
                </Link>
                <div className="feature-caption">
                  <span>Featured this week</span>
                  <span>
                    {featured.soldOut
                      ? "Sold out"
                      : featured.minPriceCents === 0
                        ? "Free entry"
                        : `From ${money(featured.minPriceCents)}`}
                  </span>
                </div>
              </>
            ) : (
              <div className="feature-empty">
                <p className="eyebrow">Coming soon</p>
                <h2>New events are on their way.</h2>
                <p>Be the first to put something on the calendar.</p>
                <Link href="/organize/new" className="btn btn-accent">
                  Create an event <ArrowUpRight size={17} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="section events-section" id="events">
        <div className="container">
          <div className="section-head">
            <div>
              <p className="eyebrow">The lineup</p>
              <h2 className="section-title">
                Happening <em>soon</em>
              </h2>
            </div>
            <p className="section-note">
              Hand-picked by people who live here. Every ticket works at the door.
            </p>
          </div>

          <div className="filters">
            <div className="chips" aria-label="Filter by category">
              {["All", ...CATEGORIES].map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`chip-filter ${category === item ? "active" : ""}`}
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="filter-selects">
              <label className="mini-select">
                <CalendarDays size={15} aria-hidden="true" />
                <span className="select-wrap">
                  <select
                    value={when}
                    onChange={(event) => setWhen(event.target.value as WhenFilter)}
                    aria-label="Filter by date"
                  >
                    <option value="any">Any date</option>
                    <option value="week">Next 7 days</option>
                    <option value="month">Next 30 days</option>
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </span>
              </label>
              <label className="mini-select">
                <MapPin size={15} aria-hidden="true" />
                <span className="select-wrap">
                  <select value={city} onChange={(event) => setCity(event.target.value)} aria-label="Filter by city">
                    <option>{ALL_CITIES}</option>
                    {cities.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </span>
              </label>
            </div>
          </div>

          <div className="results-meta">
            <p aria-live="polite">
              {totalShown} {totalShown === 1 ? "event" : "events"}
              {isFiltering ? " match your filters" : " coming up"}
            </p>
            {isFiltering ? (
              <button type="button" className="clear-filters" onClick={clearFilters}>
                Clear filters <X size={14} />
              </button>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state reveal">
              <div className="empty-icon">
                <SearchX size={26} />
              </div>
              <h3>Nothing in this room — yet.</h3>
              <p>Try a different category, city, or search term. The good stuff fills up fast.</p>
              <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                Clear filters <X size={15} />
              </button>
            </div>
          ) : (
            <div className="event-grid">
              {visible.map((event, index) => (
                <EventCard key={event.id} event={event} index={index} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section organizer-section">
        <div className="container">
          <div className="organizer-band reveal">
            <div className="band-copy">
              <p className="eyebrow eyebrow-light">For organizers</p>
              <h2>
                Your room. <em>Full house.</em>
              </h2>
              <p className="band-lede">
                Set up an event in minutes, sell tickets with clear pricing, and scan guests in at
                the door. No clunky tools and no surprise deductions.
              </p>
              <div className="band-actions">
                <Link href="/organize/new" className="btn btn-accent btn-lg">
                  Create an event <ArrowUpRight size={18} />
                </Link>
                <Link href="/organize" className="btn btn-ghost-light btn-lg">
                  Open organizer studio
                </Link>
              </div>
            </div>
            <div className="band-art" aria-hidden="true">
              <div className="band-ticket-back" />
              <div className="band-ticket">
                <div className="band-ticket-top">
                  <span className="brand">
                    entry<span className="brand-dot">.</span>
                  </span>
                  <span>ADMIT ONE</span>
                </div>
                <div className="band-ticket-divider">
                  <i />
                  <i />
                </div>
                <p className="band-ticket-kicker">Your next event</p>
                <p className="band-ticket-title">A full room.</p>
                <div className="band-ticket-bottom">
                  <span>Doors 7:00 · One good night</span>
                  <span className="barcode" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
