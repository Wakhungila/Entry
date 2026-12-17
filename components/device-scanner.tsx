"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  LoaderCircle,
  ScanLine,
  Smartphone,
  XCircle,
} from "lucide-react";
import CameraScanner from "@/components/camera-scanner";
import StatusView from "@/components/status-view";
import { formatShortDate, formatTime } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { CheckInResult } from "@/lib/types";

type ScanContext = {
  device: { id: string; name: string; location: string; status: string; checkins: number };
  event: {
    id: string;
    title: string;
    slug: string;
    venue: string;
    city: string;
    state: string;
    startsAt: string;
    endsAt: string;
    timezone: string;
  };
  stats: { sold: number; checkedIn: number };
};

type ScannerMode = "manual" | "camera";

export default function DeviceScanner({ token }: { token: string }) {
  const [context, setContext] = useState<ScanContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [mode, setMode] = useState<ScannerMode>("manual");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<CheckInResult | null>(null);
  const [online, setOnline] = useState(true);
  const [syncTick, setSyncTick] = useState(0);
  const [queued, setQueued] = useState<string[]>([]);
  const queuedRef = useRef<string[]>([]);
  useEffect(() => { queuedRef.current = queued; }, [queued]);

  const queueKey = `entry-scan-queue:${token}`;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(queueKey);
      if (raw) setQueued(JSON.parse(raw) as string[]);
    } catch {}
  }, [queueKey]);

  useEffect(() => {
    try {
      window.localStorage.setItem(queueKey, JSON.stringify(queued));
    } catch {}
  }, [queued, queueKey]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch(`/api/scan/${encodeURIComponent(token)}`, { cache: "no-store" });
      if (!response.ok) {
        setLoadError({ status: response.status, message: await errorMessage(response, "This scanner link is not available.") });
        return;
      }
      setContext((await response.json()) as ScanContext);
    } catch {
      setLoadError({ status: 0, message: "The network dropped. Check the connection and try again." });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    function onOnline() { setOnline(true); }
    function onOffline() { setOnline(false); }
    function onOnlineSync() { setOnline(true); }
    window.addEventListener("online", onOnlineSync);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!online) return;
    const toSync = queuedRef.current;
    if (toSync.length === 0) return;
    let cancelled = false;
    async function sync() {
      const remaining: string[] = [];
      for (const code of toSync) {
        if (cancelled) return;
        try {
          const response = await fetch(`/api/scan/${encodeURIComponent(token)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
          });
          if (!response.ok) {
            remaining.push(code);
          }
        } catch {
          remaining.push(code);
        }
      }
      if (!cancelled) setQueued(remaining);
    }
    void sync();
    return () => { cancelled = true; };
  }, [online, token, syncTick]);

  async function submit(raw: string, source: ScannerMode) {
    const clean = raw.trim();
    if (!clean || busy) return;
    if (!online) {
      setQueued((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      setFeedback({ status: "invalid", message: "Queued for sync when the connection returns." });
      setCode("");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/scan/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: clean }),
      });
      if (!response.ok) {
        const message = await errorMessage(response, "Could not check in that ticket.");
        if (response.status === 403 || response.status === 404 || response.status === 410) {
          setLoadError({ status: response.status, message });
          return;
        }
        setFeedback({ status: "invalid", message });
        return;
      }
      const result = (await response.json()) as CheckInResult;
      setFeedback(result);
      if (result.status === "ok") {
        setCode("");
        setContext((current) =>
          current ? { ...current, stats: { ...current.stats, checkedIn: current.stats.checkedIn + 1 } } : current,
        );
      }
    } catch {
      // Queue the scan for later sync when offline.
      setQueued((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
      setFeedback({ status: "invalid", message: "Queued for sync when the connection returns." });
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(code, "manual");
  }

  function switchMode(next: ScannerMode) {
    if (next === mode) return;
    setMode(next);
    setFeedback(null);
  }

  if (loading && !context && !loadError) {
    return (
      <div className="device-scan-page">
        <div className="device-scan-wrap">
          <div className="panel-loading">
            <LoaderCircle size={22} className="spin" /> Opening the door scanner…
          </div>
        </div>
      </div>
    );
  }

  if (loadError && !context) {
    const missing = loadError.status === 404;
    const revoked = loadError.status === 403 || loadError.status === 410;
    return (
      <StatusView
        code={missing ? "404" : revoked ? "403" : "OFF"}
        eyebrow={missing ? "Scanner · Not found" : revoked ? "Scanner · Revoked" : "Scanner · Connection"}
        title={
          missing ? (
            <>
              This scanner link <em>does not exist.</em>
            </>
          ) : revoked ? (
            <>
              This scanner link was <em>revoked.</em>
            </>
          ) : (
            <>
              The scanner could not <em>reach the door.</em>
            </>
          )
        }
        copy={
          missing
            ? "Check the link with the organizer. Each scanner device has its own private link."
            : revoked
              ? "The organizer has turned this device off, so it cannot check anyone in. Ask for a new link or use another active device."
              : `${loadError.message} Try again when the connection returns.`
        }
        actions={
          <>
            {!missing && !revoked ? (
              <button type="button" className="btn btn-primary btn-lg" onClick={() => void load()}>
                Try again
              </button>
            ) : null}
            <Link href="/" className="btn btn-secondary btn-lg">
              <ArrowLeft size={17} /> Back to discover
            </Link>
          </>
        }
        artLabel="Scanner link not active."
      />
    );
  }

  if (!context) return null;

  const { device, event, stats } = context;
  const remaining = Math.max(0, stats.sold - stats.checkedIn);
  const checkedTime =
    feedback && (feedback.status === "ok" || feedback.status === "already") && feedback.ticket.checkedInAt
      ? formatTime(feedback.ticket.checkedInAt, event.timezone)
      : "";

  return (
    <div className="device-scan-page">
      <div className="device-scan-wrap">
        <div className="device-scan-top">
          <Link href="/" className="brand" aria-label="Entry home">
            entry<span className="brand-dot">.</span>
          </Link>
          <span className="device-scan-pill">
            <Smartphone size={14} /> {device.name} · Door scanner
          </span>
        </div>

        {!online ? (
          <div className="scan-offline-banner" role="status">
            You are offline. Scans will be queued and retried when the connection returns.
          </div>
        ) : null}

        {queued.length > 0 ? (
          <div className="scan-offline-banner" role="status">
            {queued.length} scan{queued.length === 1 ? "" : "s"} queued. {online ? "Syncing…" : "Will sync when online."}
            {online ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSyncTick((t) => t + 1)} style={{ marginLeft: 8 }}>
                Retry now
              </button>
            ) : null}
          </div>
        ) : null}

        <header className="device-scan-head reveal">
          <p className="eyebrow">Door check-in · {device.name}</p>
          <h1>{event.title}</h1>
          <p className="device-scan-meta">
            {formatShortDate(event.startsAt, event.timezone)} · {formatTime(event.startsAt, event.timezone)} · {event.venue}, {event.city},{" "}
            {event.state}
          </p>
          {device.location ? <p className="device-scan-location">{device.location}</p> : null}
        </header>

        <div className="device-scan-stats reveal">
          <div>
            <strong>{stats.checkedIn}</strong>
            <span>checked in</span>
          </div>
          <div>
            <strong>{remaining}</strong>
            <span>still to arrive</span>
          </div>
          <div>
            <strong>{stats.sold}</strong>
            <span>tickets sold</span>
          </div>
        </div>

        <section className="panel device-scan-panel reveal">
          <div className="scanner">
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
              <form className="scan-form" onSubmit={handleSubmit} noValidate>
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
                  void submit(value, "camera");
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
                  <button type="button" className="btn btn-secondary btn-sm scan-next" onClick={() => setFeedback(null)}>
                    Scan next
                  </button>
                ) : null}
              </div>
            ) : null}

            <p className="scanner-hint">
              Each ticket checks in once. Scans from this device are recorded as “{device.name}”.
            </p>
          </div>
        </section>

        <p className="device-scan-note">
          Keep this page open on the door phone. If this is not your device, close the page and tell the organizer.
        </p>
      </div>
    </div>
  );
}
