"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Image as ImageIcon,
  Info,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import {
  ACCENT_PRESETS,
  CATEGORIES,
  COVER_PRESETS,
} from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { EventDetail, EventInput } from "@/lib/types";

type FormTier = {
  key: string;
  id?: string;
  name: string;
  description: string;
  price: string;
  quantity: string;
  sold: number;
  bundleSize: string;
};

type EventFormProps = {
  mode: "create" | "edit";
  initial?: EventDetail;
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function wallClock(date: Date, timeZone: string): { date: string; time: string } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
    let hour = get("hour");
    if (hour === "24") hour = "00";
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      time: `${hour}:${get("minute")}`,
    };
  } catch {
    return {
      date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    };
  }
}

function zoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    value("year"),
    value("month") - 1,
    value("day"),
    value("hour") === 24 ? 0 : value("hour"),
    value("minute"),
    value("second"),
  );
  return asUtc - date.getTime();
}

function zonedToIso(dateStr: string, timeStr: string, timeZone: string): string | null {
  const dateParts = dateStr.split("-").map(Number);
  const timeParts = timeStr.split(":").map(Number);
  if (dateParts.length !== 3 || timeParts.length !== 2) return null;
  const [year, month, day] = dateParts;
  const [hour, minute] = timeParts;
  if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) return null;
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let timestamp = guess - zoneOffsetMs(new Date(guess), timeZone);
  timestamp = guess - zoneOffsetMs(new Date(timestamp), timeZone);
  const result = new Date(timestamp);
  return Number.isNaN(result.getTime()) ? null : result.toISOString();
}

function zoneAbbreviation(timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((item) => item.type === "timeZoneName");
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

function moneyInput(priceCents: number): string {
  return (priceCents / 100).toFixed(2).replace(/\.00$/, "");
}

function buildDefaults(initial?: EventDetail) {
  // New events use the platform's home time zone so server and browser render the same value.
  // Existing events keep their own time zone.
  const timeZone = initial?.timezone ?? "America/New_York";
  if (initial) {
    const start = wallClock(new Date(initial.startsAt), timeZone);
    const end = wallClock(new Date(initial.endsAt), timeZone);
    const doors = initial.doorsAt ? wallClock(new Date(initial.doorsAt), timeZone) : null;
    return {
      timeZone,
      title: initial.title,
      category: initial.category,
      tagline: initial.tagline,
      description: initial.description,
      lineup: initial.lineup.join("\n"),
      coverUrl: initial.coverUrl,
      accent: initial.accent,
      startDate: start.date,
      startTime: start.time,
      endDate: end.date,
      endTime: end.time,
      doorsTime: doors ? doors.time : "",
      venue: initial.venue,
      address: initial.address,
      city: initial.city,
      state: initial.state,
      status: initial.status,
    };
  }
  const base = new Date(Date.now() + 30 * 86_400_000);
  const start = wallClock(base, timeZone);
  return {
    timeZone,
    title: "",
    category: "Music",
    tagline: "",
    description: "",
    lineup: "",
    coverUrl: COVER_PRESETS[0].url as string,
    accent: ACCENT_PRESETS[0] as string,
    startDate: start.date,
    startTime: "19:00",
    endDate: start.date,
    endTime: "22:00",
    doorsTime: "",
    venue: "",
    address: "",
    city: "",
    state: "NY",
    status: "draft",
  };
}

function newTierKey(): string {
  return `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function EventForm({ mode, initial }: EventFormProps) {
  const router = useRouter();
  const { toast } = useAuth();
  const defaults = useMemo(() => buildDefaults(initial), [initial]);
  const topRef = useRef<HTMLDivElement>(null);

  const [title, setTitle] = useState(defaults.title);
  const [category, setCategory] = useState(defaults.category);
  const [tagline, setTagline] = useState(defaults.tagline);
  const [description, setDescription] = useState(defaults.description);
  const [lineup, setLineup] = useState(defaults.lineup);
  const [coverUrl, setCoverUrl] = useState(defaults.coverUrl);
  const [accent, setAccent] = useState(defaults.accent);
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [startTime, setStartTime] = useState(defaults.startTime);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [endTime, setEndTime] = useState(defaults.endTime);
  const [doorsTime, setDoorsTime] = useState(defaults.doorsTime);
  const [venue, setVenue] = useState(defaults.venue);
  const [address, setAddress] = useState(defaults.address);
  const [city, setCity] = useState(defaults.city);
  const [stateName, setStateName] = useState(defaults.state);
  const [tiers, setTiers] = useState<FormTier[]>(() =>
    initial
      ? initial.tiers.map((tier) => ({
          key: tier.id,
          id: tier.id,
          name: tier.name,
          description: tier.description,
          price: moneyInput(tier.priceCents),
          quantity: String(tier.quantity),
          sold: tier.sold,
          bundleSize: String(tier.bundleSize ?? 1),
        }))
      : [
          {
            key: "initial-tier",
            name: "General Admission",
            description: "Entry for one.",
            price: "",
            quantity: "100",
            sold: 0,
            bundleSize: "1",
          },
        ],
  );
  const [error, setError] = useState("");
  const [savingAction, setSavingAction] = useState<"published" | "draft" | null>(null);
  const [seriesId, setSeriesId] = useState<string>(initial?.seriesId ?? "");
  const [seriesList, setSeriesList] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/organizer/series", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setSeriesList((d.series ?? []).map((s: { id: string; title: string }) => ({ id: s.id, title: s.title })));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const wasPublished = initial?.status === "published";
  const timeZone = defaults.timeZone;
  const tzAbbr = zoneAbbreviation(timeZone);
  const busy = savingAction !== null;

  function updateTier(key: string, patch: Partial<FormTier>) {
    setTiers((current) => current.map((tier) => (tier.key === key ? { ...tier, ...patch } : tier)));
  }

  function addTier() {
    if (tiers.length >= 8) return;
    setTiers((current) => [
      ...current,
      { key: newTierKey(), name: "", description: "", price: "", quantity: "50", sold: 0, bundleSize: "1" },
    ]);
  }

  function removeTier(key: string) {
    setTiers((current) => {
      if (current.length <= 1) return current;
      const target = current.find((tier) => tier.key === key);
      if (target && target.sold > 0) return current;
      return current.filter((tier) => tier.key !== key);
    });
  }

  function showError(message: string) {
    setError(message);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function buildPayload(status: "published" | "draft"): EventInput | string {
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3 || cleanTitle.length > 80) return "Title must be between 3 and 80 characters.";
    const cleanTagline = tagline.trim();
    if (cleanTagline.length < 10 || cleanTagline.length > 160) {
      return "Tagline must be between 10 and 160 characters.";
    }
    const cleanDescription = description.trim();
    if (cleanDescription.length < 30 || cleanDescription.length > 5000) {
      return "Description must be between 30 and 5,000 characters.";
    }
    const cleanVenue = venue.trim();
    if (cleanVenue.length < 2 || cleanVenue.length > 80) return "Enter a venue name.";
    const cleanAddress = address.trim();
    if (cleanAddress.length < 3 || cleanAddress.length > 140) return "Enter the street address.";
    const cleanCity = city.trim();
    if (cleanCity.length < 2 || cleanCity.length > 60) return "Enter the city.";
    const cleanState = stateName.trim();
    if (cleanState.length < 2 || cleanState.length > 30) return "Enter the state or region.";

    if (!startDate || !startTime) return "Choose a start date and time.";
    if (!endDate || !endTime) return "Choose an end date and time.";
    const startsAt = zonedToIso(startDate, startTime, timeZone);
    const endsAt = zonedToIso(endDate, endTime, timeZone);
    if (!startsAt) return "The start date and time are not valid.";
    if (!endsAt) return "The end date and time are not valid.";
    if (new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
      return "The event must end after it starts.";
    }
    let doorsAt: string | null = null;
    if (doorsTime) {
      doorsAt = zonedToIso(startDate, doorsTime, timeZone);
      if (!doorsAt) return "The doors time is not valid.";
      if (new Date(doorsAt).getTime() > new Date(startsAt).getTime()) {
        return "Doors must open before the event starts.";
      }
    }

    const lineupItems = lineup
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);
    if (lineupItems.length > 8) return "Add up to 8 lineup items. Put each on its own line.";
    if (lineupItems.some((item) => item.length > 90)) return "Each lineup item must be shorter than 90 characters.";

    if (tiers.length < 1) return "Add at least one ticket type.";
    const parsedTiers: EventInput["tiers"] = [];
    for (let index = 0; index < tiers.length; index += 1) {
      const tier = tiers[index];
      const label = `Ticket ${index + 1}`;
      const name = tier.name.trim();
      if (!name) return `${label}: give this ticket type a name.`;
      if (name.length > 40) return `${label}: keep the name under 40 characters.`;
      if (tier.description.trim().length > 160) return `${label}: keep the description under 160 characters.`;
      const priceText = tier.price.trim();
      if (!priceText) return `${label}: enter a price. Use 0 for a free ticket.`;
      if (!/^\d+(\.\d{1,2})?$/.test(priceText)) return `${label}: enter a price like 25 or 25.50.`;
      const priceCents = Math.round(Number(priceText) * 100);
      if (!Number.isFinite(priceCents) || priceCents > 1_000_000) return `${label}: the price is too high.`;
      const capacityText = tier.quantity.trim();
      if (!/^\d+$/.test(capacityText)) return `${label}: enter a whole number for capacity.`;
      const capacity = Number(capacityText);
      if (capacity < 1 || capacity > 100_000) return `${label}: capacity must be between 1 and 100,000.`;
      if (capacity < tier.sold) {
        return `${label}: capacity cannot be lower than ${tier.sold}, which is already sold.`;
      }
      const bundleText = tier.bundleSize.trim();
      if (!/^\d+$/.test(bundleText)) return `${label}: bundle size must be a whole number.`;
      const bundle = Number(bundleText);
      if (bundle < 1 || bundle > 20) return `${label}: bundle size must be between 1 and 20.`;
      const item: EventInput["tiers"][number] = {
        name,
        description: tier.description.trim(),
        priceCents,
        quantity: capacity,
        bundleSize: bundle,
      };
      if (tier.id) item.id = tier.id;
      parsedTiers.push(item);
    }

    return {
      title: cleanTitle,
      category,
      tagline: cleanTagline,
      description: cleanDescription,
      startsAt,
      endsAt,
      doorsAt,
      timezone: timeZone,
      venue: cleanVenue,
      address: cleanAddress,
      city: cleanCity,
      state: cleanState,
      coverUrl,
      accent,
      lineup: lineupItems,
      status,
      seriesId: seriesId || null,
      tiers: parsedTiers,
    };
  }

  async function save(status: "published" | "draft") {
    if (busy) return;
    setError("");
    const payload = buildPayload(status);
    if (typeof payload === "string") {
      showError(payload);
      return;
    }
    setSavingAction(status);
    try {
      const endpoint = mode === "create" ? "/api/events" : `/api/events/${initial?.id}`;
      const response = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        setError(await errorMessage(response, "Could not save this event."));
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const data = (await response.json()) as { event: { id: string; slug: string } };
      const message =
        status === "draft"
          ? wasPublished
            ? "Event moved to drafts."
            : "Draft saved."
          : mode === "create"
            ? "Event published. It is live in Discover."
            : wasPublished
              ? "Changes saved."
              : "Event published. It is live in Discover.";
      toast(message, "success");
      router.push(`/organize/events/${data.event.id}`);
      router.refresh();
    } catch {
      setError("The network dropped. Check your connection and try again.");
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      setSavingAction(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save("published");
  }

  const primaryLabel = wasPublished
    ? "Save changes"
    : mode === "edit"
      ? "Publish changes"
      : "Publish event";

  return (
    <form className="event-form" onSubmit={handleSubmit} noValidate>
      <div ref={topRef} />
      {error ? (
        <div className="form-error form-error-top" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="form-layout">
        <div className="form-main">
          <section className="form-card reveal">
            <div className="form-card-head">
              <span className="step-num">01</span>
              <div>
                <h2>The basics</h2>
                <p>Give people a reason to clear their evening.</p>
              </div>
            </div>

            <label className="field">
              <span>Event title</span>
              <input
                type="text"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Midnight at the Museum"
                maxLength={80}
                autoComplete="off"
              />
            </label>

            <div className="field">
              <span>Category</span>
              <div className="choice-chips" role="group" aria-label="Event category">
                {CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`choice-chip ${category === item ? "active" : ""}`}
                    aria-pressed={category === item}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span className="field-label-row">
                Tagline
                <small>
                  {tagline.length}/160
                </small>
              </span>
              <input
                type="text"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                placeholder="One clear sentence on why it is worth leaving the house."
                maxLength={160}
              />
            </label>

            <label className="field">
              <span className="field-label-row">
                Description
                <small>
                  {description.length}/5000
                </small>
              </span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={7}
                placeholder={"What happens, who it is for, and what people should bring.\n\nLeave a blank line between paragraphs."}
                maxLength={5000}
              />
            </label>

            <label className="field">
              <span>Series (optional)</span>
              <select value={seriesId} onChange={(e) => setSeriesId(e.target.value)}>
                <option value="">No series</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field-label-row">
                What&apos;s on
                <small>Optional · one per line</small>
              </span>
              <textarea
                value={lineup}
                onChange={(event) => setLineup(event.target.value)}
                rows={4}
                placeholder={"Doors and timings\nArtists, hosts, or speakers\nFood, drink, or extras"}
              />
            </label>
          </section>

          <section className="form-card reveal" style={{ "--i": 1 } as CSSProperties}>
            <div className="form-card-head">
              <span className="step-num">02</span>
              <div>
                <h2>When &amp; where</h2>
                <p>
                  All times are in <strong>{timeZone.replace(/_/g, " ")}</strong> ({tzAbbr}).
                </p>
              </div>
            </div>

            <div className="field-grid four">
              <label className="field">
                <span>Start date</span>
                <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
              </label>
              <label className="field">
                <span>Start time</span>
                <input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
              </label>
              <label className="field">
                <span>End date</span>
                <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
              </label>
              <label className="field">
                <span>End time</span>
                <input type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
              </label>
            </div>

            <label className="field field-narrow">
              <span className="field-label-row">
                Doors open
                <small>Optional</small>
              </span>
              <input type="time" value={doorsTime} onChange={(event) => setDoorsTime(event.target.value)} />
            </label>

            <div className="field-grid two">
              <label className="field">
                <span>Venue name</span>
                <input
                  type="text"
                  value={venue}
                  onChange={(event) => setVenue(event.target.value)}
                  placeholder="The Foundry"
                  maxLength={80}
                />
              </label>
              <label className="field">
                <span>Street address</span>
                <input
                  type="text"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="72 Wythe Ave"
                  maxLength={140}
                />
              </label>
            </div>

            <div className="field-grid city-grid">
              <label className="field">
                <span>City</span>
                <input
                  type="text"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  placeholder="Brooklyn"
                  maxLength={60}
                />
              </label>
              <label className="field">
                <span>State / region</span>
                <input
                  type="text"
                  value={stateName}
                  onChange={(event) => setStateName(event.target.value)}
                  placeholder="NY"
                  maxLength={30}
                />
              </label>
            </div>
          </section>

          <section className="form-card reveal" style={{ "--i": 2 } as CSSProperties}>
            <div className="form-card-head">
              <span className="step-num">03</span>
              <div>
                <h2>Tickets</h2>
                <p>Add up to 8 ticket types. You can change prices and capacity later.</p>
              </div>
            </div>

            <div className="tier-editor">
              {tiers.map((tier, index) => (
                <div className="tier-edit" key={tier.key}>
                  <div className="tier-edit-head">
                    <span className="tier-edit-num">Ticket {index + 1}</span>
                    <button
                      type="button"
                      className="tier-remove"
                      onClick={() => removeTier(tier.key)}
                      disabled={tiers.length <= 1 || tier.sold > 0}
                      title={
                        tier.sold > 0
                          ? "Tickets are already sold for this type, so it cannot be removed."
                          : tiers.length <= 1
                            ? "You need at least one ticket type."
                            : undefined
                      }
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                  <div className="field-grid tier-grid">
                    <label className="field">
                      <span>Name</span>
                      <input
                        type="text"
                        value={tier.name}
                        onChange={(event) => updateTier(tier.key, { name: event.target.value })}
                        placeholder="General Admission"
                        maxLength={40}
                      />
                    </label>
                    <label className="field">
                      <span>Price (KES)</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tier.price}
                        onChange={(event) => updateTier(tier.key, { price: event.target.value })}
                        placeholder="0 = free"
                      />
                    </label>
                    <label className="field">
                      <span>Capacity</span>
                      <input
                        type="number"
                        min={Math.max(1, tier.sold)}
                        max={100000}
                        value={tier.quantity}
                        onChange={(event) => updateTier(tier.key, { quantity: event.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>Bundle size</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={tier.bundleSize}
                        onChange={(event) => updateTier(tier.key, { bundleSize: event.target.value })}
                      />
                    </label>
                  </div>
                  <label className="field">
                    <span className="field-label-row">
                      Short description
                      <small>Optional</small>
                    </span>
                    <input
                      type="text"
                      value={tier.description}
                      onChange={(event) => updateTier(tier.key, { description: event.target.value })}
                      placeholder="What is included with this ticket?"
                      maxLength={160}
                    />
                  </label>
                  {tier.sold > 0 ? (
                    <p className="tier-sold-note">
                      <Info size={14} /> {tier.sold} already sold. Capacity cannot go below {tier.sold}, and
                      this type cannot be removed.
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            <button type="button" className="add-tier-btn" onClick={addTier} disabled={tiers.length >= 8}>
              <Plus size={17} /> Add ticket type {tiers.length >= 8 ? "(limit reached)" : ""}
            </button>
          </section>
        </div>

        <aside className="form-side">
          <section className="form-card reveal" style={{ "--i": 1 } as CSSProperties}>
            <div className="form-card-head compact">
              <span className="step-num">
                <ImageIcon size={15} />
              </span>
              <div>
                <h2>Look &amp; feel</h2>
                <p>Pick a cover and an accent for your listing.</p>
              </div>
            </div>
            <div className="cover-preview">
              <Image src={coverUrl} alt="Selected cover preview" fill sizes="360px" className="cover-img" />
              <span className="cover-preview-tag">{category}</span>
            </div>
            <p className="picker-label">Cover image</p>
            <div className="cover-grid" role="group" aria-label="Cover image">
              {COVER_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  className={`cover-option ${coverUrl === preset.url ? "active" : ""}`}
                  onClick={() => setCoverUrl(preset.url)}
                  aria-label={preset.label}
                  aria-pressed={coverUrl === preset.url}
                  title={preset.label}
                >
                  <Image src={preset.url} alt="" fill sizes="80px" className="cover-img" />
                  {coverUrl === preset.url ? (
                    <span className="cover-check">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
            <p className="picker-label">Accent color</p>
            <div className="accent-row" role="group" aria-label="Accent color">
              {ACCENT_PRESETS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`accent-swatch ${accent === color ? "active" : ""}`}
                  style={{ background: color }}
                  onClick={() => setAccent(color)}
                  aria-label={`Accent color ${color}`}
                  aria-pressed={accent === color}
                >
                  {accent === color ? <Check size={13} strokeWidth={3} /> : null}
                </button>
              ))}
            </div>
          </section>

          <section className="form-card form-publish reveal" style={{ "--i": 2 } as CSSProperties}>
            <h2>{wasPublished ? "Ready to save?" : "Ready when you are."}</h2>
            <p>
              {wasPublished
                ? "Your changes go live the moment you save. You can move the event back to drafts if you need to pause sales."
                : "Publishing puts your event in Discover straight away. Save a draft if you need more time."}
            </p>
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {savingAction === "published" ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Saving…
                </>
              ) : (
                primaryLabel
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg btn-block"
              disabled={busy}
              onClick={() => void save("draft")}
            >
              {savingAction === "draft" ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Saving…
                </>
              ) : wasPublished ? (
                "Move to drafts"
              ) : (
                "Save as draft"
              )}
            </button>
            <Link href={initial ? `/organize/events/${initial.id}` : "/organize"} className="form-cancel">
              <ArrowLeft size={13} /> Cancel
            </Link>
            <ul className="publish-notes">
              <li>
                <Check size={14} /> Live on Discover once published
              </li>
              <li>
                <Check size={14} /> Tickets appear in each buyer&apos;s wallet
              </li>
              <li>
                <Check size={14} /> QR check-in ready at the door
              </li>
            </ul>
          </section>
        </aside>
      </div>

      <div className="mobile-form-actions">
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void save("draft")}>
          {savingAction === "draft" ? <LoaderCircle size={17} className="spin" /> : wasPublished ? "Draft" : "Save draft"}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {savingAction === "published" ? <LoaderCircle size={17} className="spin" /> : primaryLabel}
        </button>
      </div>
    </form>
  );
}
