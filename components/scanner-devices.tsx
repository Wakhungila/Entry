"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Ban,
  Copy,
  ExternalLink,
  Link2,
  LoaderCircle,
  Plus,
  RotateCcw,
  ScanLine,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth-context";
import Modal from "@/components/modal";
import { ConfirmDialog, formatAdminDateTime } from "@/components/admin/admin-ui";
import { errorMessage } from "@/lib/http";
import type { ScannerDevice } from "@/lib/types";

export default function ScannerDevices({
  eventId,
  eventTimezone,
  isPast,
}: {
  eventId: string;
  eventTimezone: string;
  isPast: boolean;
}) {
  const { toast } = useAuth();
  const [devices, setDevices] = useState<ScannerDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [formError, setFormError] = useState("");
  const [adding, setAdding] = useState(false);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ScannerDevice | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/organizer/events/${eventId}/devices`, { cache: "no-store" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not load scanner devices."));
      const data = (await response.json()) as { devices: ScannerDevice[] };
      setDevices(data.devices);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load scanner devices.");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void load();
  }, [load]);

  function openAdd() {
    setName("");
    setLocation("");
    setFormError("");
    setAddOpen(true);
  }

  async function addDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    setFormError("");
    if (name.trim().length < 2) {
      setFormError("Give this device a name, for example “Main door”.");
      return;
    }
    setAdding(true);
    try {
      const response = await fetch(`/api/organizer/events/${eventId}/devices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), location: location.trim() }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not add this scanner device."));
      const data = (await response.json()) as { device: ScannerDevice };
      setDevices((current) => [...current, data.device]);
      setFreshId(data.device.id);
      setAddOpen(false);
      toast(`“${data.device.name}” is ready. Copy its link and open it on the door phone.`, "success");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not add this scanner device.";
      setFormError(message);
      toast(message, "error");
    } finally {
      setAdding(false);
    }
  }

  function scannerUrl(token: string): string {
    if (typeof window === "undefined") return `/scan/${token}`;
    return `${window.location.origin}/scan/${token}`;
  }

  async function copyLink(device: ScannerDevice) {
    const url = scannerUrl(device.token);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error("Clipboard not available");
      }
      toast(`Scanner link for “${device.name}” copied.`, "success");
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = url;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(area);
        toast(copied ? `Scanner link for “${device.name}” copied.` : "Could not copy the link. Open the scanner and copy its address.", copied ? "success" : "error");
      } catch {
        toast("Could not copy the link. Open the scanner and copy its address.", "error");
      }
    }
  }

  async function setStatus(device: ScannerDevice, status: "active" | "revoked") {
    if (rowBusy) return;
    setRowBusy(device.id);
    try {
      const response = await fetch(`/api/organizer/events/${eventId}/devices/${device.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not update this device."));
      const data = (await response.json()) as { device: ScannerDevice };
      setDevices((current) => current.map((item) => (item.id === device.id ? data.device : item)));
      toast(
        status === "revoked"
          ? `“${device.name}” is revoked. Its scanner link stops working at once.`
          : `“${device.name}” is active again.`,
        "success",
      );
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not update this device.", "error");
    } finally {
      setRowBusy(null);
    }
  }

  async function confirmDelete() {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      const response = await fetch(`/api/organizer/events/${eventId}/devices/${deleting.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await errorMessage(response, "Could not remove this device."));
      setDevices((current) => current.filter((item) => item.id !== deleting.id));
      toast(`“${deleting.name}” was removed. Past check-ins keep its name.`, "success");
      setDeleting(null);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not remove this device.", "error");
    } finally {
      setDeleteBusy(false);
    }
  }

  const activeCount = devices.filter((device) => device.status === "active").length;
  const totalCheckins = devices.reduce((sum, device) => sum + device.checkins, 0);

  return (
    <section className="panel devices-panel reveal" aria-label="Scanner devices">
      <div className="devices-head">
        <div>
          <p className="eyebrow">Door devices</p>
          <h2>
            Scanner devices <span>{devices.length}</span>
          </h2>
          <p className="devices-sub">
            Give each door phone or tablet its own scanner link. No account is needed on the device, and every scan is recorded with its
            name. Revoke a link at once if a device goes missing.
          </p>
        </div>
        {!isPast ? (
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={17} /> Add device
          </button>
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

      {loading && devices.length === 0 ? (
        <div className="devices-loading">
          <LoaderCircle size={18} className="spin" /> Loading scanner devices…
        </div>
      ) : null}

      {!error && !loading && devices.length === 0 ? (
        <div className="devices-empty">
          <div className="empty-icon">
            <Smartphone size={24} />
          </div>
          <h3>{isPast ? "No scanner devices were added." : "No devices yet."}</h3>
          <p>
            {isPast
              ? "This event has ended. Its check-in history is still in the guest list above."
              : "Add a device for each entrance, copy its link, and open that link on the door phone. It opens a simple scanner page."}
          </p>
          {!isPast ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={openAdd}>
              <Plus size={15} /> Add the first device
            </button>
          ) : null}
        </div>
      ) : null}

      {devices.length > 0 ? (
        <>
          <div className="devices-summary">
            <span>
              <ScanLine size={14} /> {activeCount} active · {devices.length - activeCount} revoked
            </span>
            <span>{totalCheckins} check-in{totalCheckins === 1 ? "" : "s"} recorded through devices</span>
          </div>
          <ul className="devices-list">
            {devices.map((device) => {
              const active = device.status === "active";
              const busy = rowBusy === device.id;
              return (
                <li key={device.id} className={`device-row ${active ? "" : "revoked"} ${freshId === device.id ? "fresh" : ""}`}>
                  <div className="device-icon">
                    <Smartphone size={19} />
                  </div>
                  <div className="device-main">
                    <div className="device-title">
                      <strong>{device.name}</strong>
                      <span className={`admin-pill ${active ? "ok" : "blocked"}`}>{active ? "Active" : "Revoked"}</span>
                      {freshId === device.id ? <span className="admin-pill method-camera">New</span> : null}
                    </div>
                    <p className="device-location">{device.location || "No location note"}</p>
                    <p className="device-meta">
                      <span>
                        <ScanLine size={13} /> {device.checkins} check-in{device.checkins === 1 ? "" : "s"}
                      </span>
                      <span>
                        <Link2 size={13} /> Last opened{" "}
                        {device.lastSeenAt ? formatAdminDateTime(device.lastSeenAt, eventTimezone) : "never"}
                      </span>
                    </p>
                  </div>
                  <div className="device-actions">
                    <button type="button" className="btn btn-secondary btn-xs" onClick={() => void copyLink(device)}>
                      <Copy size={13} /> Copy link
                    </button>
                    {active ? (
                      <Link href={`/scan/${device.token}`} className="btn btn-secondary btn-xs" target="_blank" rel="noreferrer">
                        <ExternalLink size={13} /> Open
                      </Link>
                    ) : (
                      <span className="device-revoked-note">Link disabled</span>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() => void setStatus(device, active ? "revoked" : "active")}
                      disabled={busy}
                    >
                      {busy ? <LoaderCircle size={13} className="spin" /> : active ? <Ban size={13} /> : <RotateCcw size={13} />}
                      {active ? "Revoke" : "Restore"}
                    </button>
                    <button
                      type="button"
                      className="admin-icon-btn danger"
                      onClick={() => setDeleting(device)}
                      title="Remove device"
                      aria-label={`Remove ${device.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      <Modal open={addOpen} onClose={() => (adding ? undefined : setAddOpen(false))} title="Add scanner device" size="sm">
        <form className="confirm-dialog device-form" onSubmit={addDevice} noValidate>
          <p className="eyebrow">New door device</p>
          <h2>Add a scanner device</h2>
          <p className="confirm-copy">
            Each device gets a private link that opens the scanner page without an account. Use one per entrance or door team.
          </p>
          <label className="field">
            <span>Device name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setFormError("");
              }}
              placeholder="Main door"
              maxLength={50}
              data-autofocus
            />
          </label>
          <label className="field">
            <span>
              Location <small>optional</small>
            </span>
            <input
              type="text"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Front entrance · 72 Wythe Ave"
              maxLength={80}
            />
          </label>
          {formError ? (
            <div className="form-error" role="alert">
              <AlertCircle size={16} />
              <span>{formError}</span>
            </div>
          ) : null}
          <div className="confirm-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)} disabled={adding}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {adding ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
              Add device
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Remove “${deleting.name}”?` : "Remove device?"}
        eyebrow="Remove device"
        confirmLabel="Remove device"
        busy={deleteBusy}
        onClose={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={() => void confirmDelete()}
      >
        {deleting ? (
          <p>
            The scanner link stops working immediately. {deleting.checkins} past check-in{deleting.checkins === 1 ? "" : "s"} keep the name
            “{deleting.name}” in the record. {deleting.status === "revoked" ? "" : "To pause it for a short time instead, use Revoke."}
          </p>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
