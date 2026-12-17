"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  LoaderCircle,
  Pause,
  Pencil,
  Play,
  ScanLine,
  Search,
  XCircle,
} from "lucide-react";
import AuthGate from "@/components/auth-gate";
import CameraScanner from "@/components/camera-scanner";
import { useAuth } from "@/components/auth-context";
import Modal from "@/components/modal";
import ScannerDevices from "@/components/scanner-devices";
import {
  formatShortDate,
  formatTime,
  initials,
  money,
} from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type {
  Attendee,
  CheckInResult,
  EventDetail,
} from "@/lib/types";

type ManageData = {
  event: EventDetail;
  attendees: Attendee[];
  stats: {
    grossCents: number;
    sold: number;
    capacity: number;
    remaining: number;
    checkedIn: number;
    orders: number;
  };
};

type GuestFilter = "all" | "in" | "out";
type ScannerMode = "manual" | "camera";

function CheckInDialog({
  open,
  onClose,
  eventTitle,
  timeZone,
  onCheckIn,
}: {
  open: boolean;
  onClose: () => void;
  eventTitle: string;
  timeZone: string;
  onCheckIn: (code: string, source: "manual" | "camera") => Promise<CheckInResult>;
}) {
  const [mode, setMode] = useState<ScannerMode>("manual");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<CheckInResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode("manual");
    setCode("");
    setBusy(false);
    setFeedback(null);
  }, [open]);

  async function submit(raw: string) {
    const clean = raw.trim();
    if (!clean || busy) return;
    setBusy(true);
    try {
      const result = await onCheckIn(clean, mode);
      setFeedback(result);
      if (result.status === "ok") setCode("");
    } catch {
      setFeedback({ status: "invalid", message: "The network dropped. Try again." });
    } finally {
      setBusy(false);
    }
  }

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(code);
  }

  function switchMode(next: ScannerMode) {
    if (next === mode) return;
    setMode(next);
    setFeedback(null);
  }

  const checkedTime =
    feedback && (feedback.status === "ok" || feedback.status === "already") && feedback.ticket.checkedInAt
      ? formatTime(feedback.ticket.checkedInAt, timeZone)
      : "";

  return (
    <Modal open={open} onClose={onClose} title="Scan tickets" size="md">
      <div className="scanner">
        <div className="scanner-head">
          <p className="eyebrow">Door check-in</p>
          <h2>Scan tickets</h2>
          <p>{eventTitle}</p>
        </div>

        <div className="scanner-tabs" role="tablist" aria-label="Check-in method">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "manual"}
            className={`scanner-tab ${mode === "manual" ? "active" : ""}`}
            onClick={() => switchMode("manual")}
          >
            Enter code
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "camera"}
            className={`scanner-tab ${mode === "camera" ? "active" : ""}`}
            onClick={() => switchMode("camera")}
          >
            <Camera size={15} /> Use camera
          </button>
        </div>

        {mode === "manual" ? (
          <form className="scan-form" onSubmit={handleManualSubmit} noValidate>
            <label className="field">
              <span>Ticket code</span>
              <input
                type="text"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase());
                  if (feedback) setFeedback(null);
                }}
                placeholder="ENT-XXXX-XXXX"
                className="code-input"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={24}
                data-autofocus
              />
            </label>
            <button type="submit" className="btn btn-primary btn-lg" disabled={busy || !code.trim()}>
              {busy ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Checking…
                </>
              ) : (
                <>
                  <ScanLine size={18} /> Check in
                </>
              )}
            </button>
          </form>
        ) : (
          <CameraScanner
            paused={feedback !== null || busy}
            onDetect={(value) => {
              if (feedback || busy) return;
              void submit(value);
            }}
            onFallback={() => switchMode("manual")}
          />
        )}

        {feedback ? (
          <div className={`scan-result scan-${feedback.status}`} role="status" aria-live="polite">
            <div className="scan-result-icon">
              {feedback.status === "ok" ? (
                <CheckCircle2 size={24} />
              ) : feedback.status === "already" ? (
                <AlertTriangle size={24} />
              ) : (
                <XCircle size={24} />
              )}
            </div>
            <div className="scan-result-copy">
              {feedback.status === "invalid" ? (
                <>
                  <strong>Not valid</strong>
                  <p>{feedback.message}</p>
                </>
              ) : (
                <>
                  <strong>
                    {feedback.status === "ok" ? "Checked in" : "Already checked in"} — {feedback.ticket.name}
                  </strong>
                  <p>
                    {feedback.ticket.tierName} · {feedback.ticket.code}
                  </p>
                  <p>
                    {feedback.status === "ok"
                      ? `Entry recorded at ${checkedTime}.`
                      : `First scanned at ${checkedTime}. This ticket has been used.`}
                  </p>
                </>
              )}
            </div>
            {mode === "camera" && feedback.status !== "invalid" ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm scan-next"
                onClick={() => setFeedback(null)}
              >
                Scan next
              </button>
            ) : null}
          </div>
        ) : null}

        <p className="scanner-hint">Each ticket checks in once. You can also press Check in on any guest in the list.</p>
      </div>
    </Modal>
  );
}

export default function ManageEvent() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { user, toast } = useAuth();
  const [data, setData] = useState<ManageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [guestFilter, setGuestFilter] = useState<GuestFilter>("all");
  const [visibleCount, setVisibleCount] = useState(40);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [salesBusy, setSalesBusy] = useState(false);
  const [merchItems, setMerchItems] = useState<{ id: string; name: string; price_cents: number; stock: number }[]>([]);
  const [merchName, setMerchName] = useState("");
  const [merchPrice, setMerchPrice] = useState("");
  const [merchStock, setMerchStock] = useState("");
  const [merchBusy, setMerchBusy] = useState(false);
  const [compTierId, setCompTierId] = useState("");
  const [compQty, setCompQty] = useState("1");
  const [compName, setCompName] = useState("");
  const [compBusy, setCompBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/organizer/events/${eventId}`, { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load this event."));
      const payload = (await response.json()) as ManageData;
      setData(payload);
      const merchRes = await fetch(`/api/organizer/events/${eventId}/merch`, { cache: "no-store" });
      if (merchRes.ok) {
        const merchPayload = (await merchRes.json()) as { items: typeof merchItems };
        setMerchItems(merchPayload.items ?? []);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load this event.");
    } finally {
      setLoading(false);
    }
  }, [user, eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setVisibleCount(40);
  }, [query, guestFilter]);

  useEffect(() => {
    if (data && !compTierId && data.event.tiers.length > 0) {
      setCompTierId(data.event.tiers[0].id);
    }
  }, [data, compTierId]);

  const checkIn = useCallback(
    async (code: string, source: "list" | "manual" | "camera" = "list"): Promise<CheckInResult> => {
      if (!data) return { status: "invalid", message: "Event not loaded yet." };
      try {
        const response = await fetch("/api/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventId: data.event.id, code, source }),
        });
        if (!response.ok) {
          return {
            status: "invalid",
            message: await errorMessage(response, "Could not check in that ticket."),
          };
        }
        const result = (await response.json()) as CheckInResult;
        if (result.status === "ok") {
          const checkedAt = result.ticket.checkedInAt ?? new Date().toISOString();
          setData((current) => {
            if (!current) return current;
            return {
              ...current,
              attendees: current.attendees.map((attendee) =>
                attendee.id === result.ticket.id ? { ...attendee, checkedInAt: checkedAt } : attendee,
              ),
              stats: { ...current.stats, checkedIn: current.stats.checkedIn + 1 },
            };
          });
          toast(`${result.ticket.name} is checked in.`, "success");
        } else if (result.status === "already") {
          toast(`${result.ticket.name} was already checked in.`);
        }
        return result;
      } catch {
        return { status: "invalid", message: "The network dropped. Check your connection and try again." };
      }
    },
    [data, toast],
  );

  async function checkInRow(attendee: Attendee) {
    if (rowBusy) return;
    setRowBusy(attendee.id);
    const result = await checkIn(attendee.code, "list");
    setRowBusy(null);
    if (result.status === "invalid") toast(result.message, "error");
  }

  async function toggleSalesPaused() {
    if (!data || salesBusy) return;
    const nextPaused = !data.event.salesPaused;
    setSalesBusy(true);
    try {
      const response = await fetch(`/api/events/${data.event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ salesPaused: nextPaused }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not update ticket sales."));
      setData((current) =>
        current ? { ...current, event: { ...current.event, salesPaused: nextPaused } } : current,
      );
      toast(nextPaused ? "Ticket sales are paused. Existing tickets stay valid." : "Ticket sales are open again.", "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not update ticket sales.", "error");
    } finally {
      setSalesBusy(false);
    }
  }

  async function addMerch() {
    if (merchBusy) return;
    const price = Math.round(Number(merchPrice) * 100);
    const stock = Number(merchStock);
    if (merchName.trim().length < 2) {
      toast("Enter a merch name.", "error");
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      toast("Enter a valid price.", "error");
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      toast("Enter a valid stock count.", "error");
      return;
    }
    setMerchBusy(true);
    try {
      const response = await fetch(`/api/organizer/events/${eventId}/merch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: merchName.trim(), priceCents: price, stock }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not add merch."));
      setMerchName("");
      setMerchPrice("");
      setMerchStock("");
      const merchRes = await fetch(`/api/organizer/events/${eventId}/merch`, { cache: "no-store" });
      if (merchRes.ok) setMerchItems(((await merchRes.json()) as { items: typeof merchItems }).items ?? []);
      toast("Merch added.", "success");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not add merch.", "error");
    } finally {
      setMerchBusy(false);
    }
  }

  async function deleteMerch(id: string) {
    try {
      await fetch(`/api/organizer/events/${eventId}/merch/${id}`, { method: "DELETE" });
      setMerchItems((current) => current.filter((m) => m.id !== id));
      toast("Merch removed.", "success");
    } catch {
      toast("Could not remove merch.", "error");
    }
  }

  async function issueComp() {
    if (compBusy) return;
    const quantity = Number(compQty);
    if (!compTierId) {
      toast("Choose a ticket type.", "error");
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      toast("Choose a quantity of at least 1.", "error");
      return;
    }
    setCompBusy(true);
    try {
      const response = await fetch(`/api/organizer/events/${eventId}/comp-tickets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tierId: compTierId,
          quantity,
          attendeeName: compName.trim() || undefined,
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not issue comp tickets."));
      const data = (await response.json()) as { tickets: { id: string }[] };
      toast(`Issued ${data.tickets.length} comp ticket${data.tickets.length === 1 ? "" : "s"}.`, "success");
      setCompName("");
      setCompQty("1");
      await load();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not issue comp tickets.", "error");
    } finally {
      setCompBusy(false);
    }
  }

  const counts = useMemo(() => {
    const attendees = data?.attendees ?? [];
    const checked = attendees.filter((attendee) => attendee.checkedInAt !== null).length;
    return { all: attendees.length, in: checked, out: attendees.length - checked };
  }, [data]);

  const filteredAttendees = useMemo(() => {
    const attendees = data?.attendees ?? [];
    const needle = query.trim().toLowerCase();
    return attendees.filter((attendee) => {
      if (guestFilter === "in" && !attendee.checkedInAt) return false;
      if (guestFilter === "out" && attendee.checkedInAt) return false;
      if (!needle) return true;
      return [attendee.name, attendee.email, attendee.code, attendee.tierName, attendee.orderReference]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [data, query, guestFilter]);

  if (!user) {
    return (
      <AuthGate
        icon={<ScanLine size={26} />}
        eyebrow="Organizer studio"
        title={
          <>
            Run the <em>door.</em>
          </>
        }
        copy="Sign in to see your guest list, track sales, and scan tickets at the door."
      />
    );
  }

  if (loading && !data) {
    return (
      <div className="container">
        <div className="panel-loading">
          <LoaderCircle size={22} className="spin" /> Loading your event…
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container">
        <div className="panel-error" role="alert">
          <p>{error || "Event not found."}</p>
          <div className="panel-error-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void load()}>
              Try again
            </button>
            <Link href="/organize" className="btn btn-primary btn-sm">
              Back to organizer studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { event, attendees, stats } = data;
  const compUsed = event.tiers.reduce((sum, tier) => sum + (tier.compSold ?? 0), 0);
  const compRemaining = Math.max(0, 10 - compUsed);
  const isPast = event.isPast;
  const statusLabel = isPast
    ? "Past event"
    : event.status === "published"
      ? event.salesPaused
        ? "Sales paused"
        : "On sale"
      : "Draft";
  const statusClass = isPast
    ? "status-past"
    : event.status === "published"
      ? event.salesPaused
        ? "status-paused"
        : "status-live"
      : "status-draft";
  const scanRate = stats.sold > 0 ? Math.round((stats.checkedIn / stats.sold) * 100) : 0;
  const avgOrder = stats.orders > 0 ? Math.round(stats.grossCents / stats.orders) : 0;
  const shown = filteredAttendees.slice(0, visibleCount);
  const remainingGuests = counts.out;

  return (
    <div className="manage-page">
      <div className="container">
        <Link href="/organize" className="crumb back-crumb">
          <ArrowLeft size={15} /> All events
        </Link>

        <div className="manage-head reveal">
          <div className="manage-title-wrap">
            <div className="manage-thumb">
              <Image src={event.coverUrl} alt="" fill sizes="88px" className="cover-img" />
            </div>
            <div>
              <div className="manage-kicker">
                <span className={`org-status ${statusClass}`}>{statusLabel}</span>
                <span className="manage-meta">
                  {formatShortDate(event.startsAt, event.timezone)} · {formatTime(event.startsAt, event.timezone)}
                </span>
              </div>
              <h1 className="manage-title">{event.title}</h1>
              <p className="manage-sub">
                {event.venue}, {event.city} · {event.category}
              </p>
            </div>
          </div>
          <div className="manage-actions">
            {event.status === "published" ? (
              <Link href={`/events/${event.slug}`} className="btn btn-secondary" target="_blank" rel="noreferrer">
                <Eye size={16} /> View page
              </Link>
            ) : (
              <span className="draft-note">
                <EyeOff size={15} /> Draft — only you can see this
              </span>
            )}
            {event.status === "published" && !isPast ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void toggleSalesPaused()}
                disabled={salesBusy}
              >
                {salesBusy ? <LoaderCircle size={16} className="spin" /> : event.salesPaused ? <Play size={16} /> : <Pause size={16} />}
                {event.salesPaused ? "Resume sales" : "Pause sales"}
              </button>
            ) : null}
            <Link href={`/organize/events/${event.id}/edit`} className="btn btn-primary">
              <Pencil size={16} /> Edit event
            </Link>
          </div>
        </div>

        <div className="panel reveal" style={{ marginTop: 16 }}>
          <h3>Merch &amp; add-ons</h3>
          <div className="field-grid two" style={{ marginTop: 8 }}>
            <label className="field">
              <span>Name</span>
              <input value={merchName} onChange={(e) => setMerchName(e.target.value)} placeholder="T-shirt" />
            </label>
            <label className="field">
              <span>Price (major units)</span>
              <input value={merchPrice} onChange={(e) => setMerchPrice(e.target.value)} placeholder="25" />
            </label>
            <label className="field">
              <span>Stock</span>
              <input value={merchStock} onChange={(e) => setMerchStock(e.target.value)} placeholder="20" />
            </label>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => void addMerch()} disabled={merchBusy} style={{ marginTop: 8 }}>
            {merchBusy ? "Adding…" : "Add merch"}
          </button>
          {merchItems.length > 0 ? (
            <ul style={{ marginTop: 12, listStyle: "none", padding: 0 }}>
              {merchItems.map((m) => (
                <li key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
                  <span>
                    {m.name} · {money(m.price_cents)} · stock {m.stock}
                  </span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void deleteMerch(m.id)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="panel reveal" style={{ marginTop: 16 }}>
          <h3>Comp tickets</h3>
          <p className="manage-meta" style={{ marginTop: 4 }}>
            {compRemaining} of 10 comp tickets remaining for this event.
          </p>
          <div className="field-grid two" style={{ marginTop: 8 }}>
            <label className="field">
              <span>Ticket type</span>
              <select value={compTierId} onChange={(e) => setCompTierId(e.target.value)}>
                {event.tiers.map((tier) => (
                  <option key={tier.id} value={tier.id}>
                    {tier.name} · {money(tier.priceCents)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Quantity</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, compRemaining)}
                value={compQty}
                onChange={(e) => setCompQty(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Attendee name (optional)</span>
              <input
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="Comp guest"
              />
            </label>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void issueComp()}
            disabled={compBusy || compRemaining <= 0}
            style={{ marginTop: 8 }}
          >
            {compBusy ? "Issuing…" : "Issue comp tickets"}
          </button>
        </div>

        <div className="stat-grid reveal">
          <div className="stat-card dark">
            <div className="stat-label">Ticket sales</div>
            <div className="stat-value">{money(stats.grossCents)}</div>
            <div className="stat-foot">Before fees · test payments</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Tickets sold</div>
            <div className="stat-value">
              {stats.sold}
              <span className="stat-suffix"> / {stats.capacity}</span>
            </div>
            <div className="stat-foot">{stats.remaining} still available</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">
              <ScanLine size={14} /> Checked in
            </div>
            <div className="stat-value">{stats.checkedIn}</div>
            <div className="stat-foot">
              {scanRate}% scanned · {remainingGuests} still to arrive
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Orders</div>
            <div className="stat-value">{stats.orders}</div>
            <div className="stat-foot">Avg. {money(avgOrder)} per order</div>
          </div>
        </div>

        <div className="manage-columns">
          <section className="panel attendees-panel reveal">
            <div className="attendees-head">
              <div>
                <p className="eyebrow">Guest list</p>
                <h2>
                  Who&apos;s coming <span>{counts.all}</span>
                </h2>
              </div>
              {!isPast ? (
                <button type="button" className="btn btn-primary" onClick={() => setScanOpen(true)}>
                  <ScanLine size={17} /> Scan tickets
                </button>
              ) : null}
            </div>

            <div className="attendees-tools">
              <div className="attendee-search">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(changeEvent) => setQuery(changeEvent.target.value)}
                  placeholder="Search name, email, or code"
                  aria-label="Search guests"
                />
              </div>
              <div className="guest-filter" role="group" aria-label="Filter guests">
                <button
                  type="button"
                  className={guestFilter === "all" ? "active" : ""}
                  aria-pressed={guestFilter === "all"}
                  onClick={() => setGuestFilter("all")}
                >
                  All <span>{counts.all}</span>
                </button>
                <button
                  type="button"
                  className={guestFilter === "in" ? "active" : ""}
                  aria-pressed={guestFilter === "in"}
                  onClick={() => setGuestFilter("in")}
                >
                  Checked in <span>{counts.in}</span>
                </button>
                <button
                  type="button"
                  className={guestFilter === "out" ? "active" : ""}
                  aria-pressed={guestFilter === "out"}
                  onClick={() => setGuestFilter("out")}
                >
                  Not yet <span>{counts.out}</span>
                </button>
              </div>
            </div>

            {counts.all === 0 ? (
              <div className="attendees-empty">
                <div className="empty-icon">
                  <ScanLine size={24} />
                </div>
                <h3>No tickets sold yet.</h3>
                <p>
                  {event.status === "published"
                    ? "Share your event page, or open the scanner on the night to check guests in."
                    : "Publish this event and share the page to start selling tickets."}
                </p>
                {event.status === "published" ? (
                  <Link href={`/events/${event.slug}`} className="btn btn-secondary btn-sm" target="_blank" rel="noreferrer">
                    Open public page <Eye size={15} />
                  </Link>
                ) : null}
              </div>
            ) : filteredAttendees.length === 0 ? (
              <div className="attendees-empty">
                <h3>No guests match.</h3>
                <p>Try a different name, code, or filter.</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setQuery("");
                    setGuestFilter("all");
                  }}
                >
                  Clear guest filters
                </button>
              </div>
            ) : (
              <>
                <div className="attendee-list">
                  <div className="attendee-row attendee-head" aria-hidden="true">
                    <span>Guest</span>
                    <span>Ticket</span>
                    <span>Status</span>
                    <span />
                  </div>
                  {shown.map((attendee) => (
                    <div className="attendee-row" key={attendee.id}>
                      <div className="attendee-guest">
                        <span className="guest-avatar">{initials(attendee.name)}</span>
                        <div>
                          <strong>{attendee.name}</strong>
                          <span>{attendee.email}</span>
                        </div>
                      </div>
                      <div className="attendee-ticket">
                        <strong>{attendee.tierName}</strong>
                        <span>Order {attendee.orderReference}</span>
                        <code>{attendee.code}</code>
                      </div>
                      <div className="attendee-status">
                        {attendee.checkedInAt ? (
                          <span className="checkin-pill done">
                            <Check size={13} /> In · {formatTime(attendee.checkedInAt, event.timezone)}
                          </span>
                        ) : (
                          <span className="checkin-pill waiting">Not yet</span>
                        )}
                      </div>
                      <div className="attendee-action">
                        {attendee.checkedInAt ? (
                          <span className="attendee-checked" aria-label="Checked in">
                            <Check size={15} />
                          </span>
                        ) : !isPast ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            onClick={() => void checkInRow(attendee)}
                            disabled={rowBusy === attendee.id}
                          >
                            {rowBusy === attendee.id ? (
                              <LoaderCircle size={14} className="spin" />
                            ) : (
                              "Check in"
                            )}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
                {filteredAttendees.length > visibleCount ? (
                  <div className="attendees-more">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setVisibleCount((count) => count + 60)}
                    >
                      Show more guests ({filteredAttendees.length - visibleCount} left)
                    </button>
                  </div>
                ) : (
                  <p className="attendees-count-note">
                    Showing {shown.length} of {filteredAttendees.length} guests
                  </p>
                )}
              </>
            )}
          </section>

          <aside className="manage-side">
            <section className="panel door-panel reveal" style={{ "--i": 1 } as CSSProperties}>
              <p className="eyebrow eyebrow-light">At the door</p>
              <h2>{isPast ? "That's a wrap." : "Ready for guests."}</h2>
              <p>
                {isPast
                  ? "Ticket sales and check-in are closed for this event. The full guest list and scan history stay below."
                  : event.salesPaused
                    ? "Ticket sales are paused, so no new orders can come in. Door check-in still works as usual for tickets already sold."
                    : "Scan QR codes from wallets or type a ticket code. Each ticket checks in once, and the list updates right here."}
              </p>
              {!isPast ? (
                <button type="button" className="btn btn-accent btn-lg btn-block" onClick={() => setScanOpen(true)}>
                  <ScanLine size={18} /> Open scanner
                </button>
              ) : null}
              <div className="door-panel-stats">
                <div>
                  <strong>{stats.checkedIn}</strong>
                  <span>checked in</span>
                </div>
                <div>
                  <strong>{remainingGuests}</strong>
                  <span>still to arrive</span>
                </div>
              </div>
            </section>

            <section className="panel tier-breakdown reveal" style={{ "--i": 2 } as CSSProperties}>
              <p className="eyebrow">Sales by ticket</p>
              <h2>Ticket types</h2>
              <div className="tier-breakdown-list">
                {event.tiers.map((tier) => {
                  const capacity = tier.quantity * (tier.bundleSize ?? 1);
                  const percent = capacity > 0 ? Math.min(100, Math.round((tier.sold / capacity) * 100)) : 0;
                  return (
                    <div className="tier-breakdown-row" key={tier.id}>
                      <div className="tier-breakdown-top">
                        <div>
                          <strong>{tier.name}</strong>
                          <span>
                            {money(tier.priceCents)} · {tier.sold} / {tier.quantity * (tier.bundleSize ?? 1)} sold
                          </span>
                        </div>
                        <strong className="tier-breakdown-gross">{money(tier.priceCents * tier.sold)}</strong>
                      </div>
                      <div className="progress" aria-hidden="true">
                        <span style={{ width: `${percent}%`, background: event.accent }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>

        <ScannerDevices eventId={event.id} eventTimezone={event.timezone} isPast={isPast} />
      </div>

      <CheckInDialog
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        eventTitle={event.title}
        timeZone={event.timezone}
        onCheckIn={checkIn}
      />
    </div>
  );
}
