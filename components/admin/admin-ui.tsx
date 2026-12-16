"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import Modal from "@/components/modal";
import type { AccessKind, CheckInMethod, UserRole } from "@/lib/types";

export function AdminPageHead({
  eyebrow,
  title,
  sub,
  actions,
}: {
  eyebrow: string;
  title: ReactNode;
  sub: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head admin-page-head reveal">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="page-title">{title}</h1>
        <p className="page-sub">{sub}</p>
      </div>
      {actions ? <div className="admin-head-actions">{actions}</div> : null}
    </div>
  );
}

export function AdminLoading({ label = "Loading admin data…" }: { label?: string }) {
  return (
    <div className="panel-loading" role="status">
      <LoaderCircle size={20} className="spin" /> {label}
    </div>
  );
}

export function AdminError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="panel-error" role="alert">
      <p>{message}</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
        <RefreshCw size={14} /> Try again
      </button>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  eyebrow = "Please confirm",
  children,
  confirmLabel = "Confirm",
  busy = false,
  tone = "danger",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={() => (busy ? undefined : onClose())} title={title} size="sm">
      <div className="confirm-dialog">
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <div className="confirm-copy">{children}</div>
        <div className="confirm-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? <LoaderCircle size={16} className="spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function BlockDialog({
  open,
  title,
  description,
  confirmLabel = "Block access",
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  return (
    <Modal open={open} onClose={() => (busy ? undefined : onClose())} title={title} size="sm">
      <form
        className="confirm-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(reason.trim());
        }}
      >
        <p className="eyebrow">Block access</p>
        <h2>{title}</h2>
        <div className="confirm-copy">{description}</div>
        <label className="field">
          <span>Reason (optional)</span>
          <textarea
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Shown on the blocked page and in the admin log."
            maxLength={200}
          />
        </label>
        <div className="confirm-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function formatAdminDate(iso: string, timeZone = "America/New_York"): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone }).format(new Date(iso));
}

export function formatAdminDateTime(iso: string, timeZone = "America/New_York"): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

export function methodLabel(method: CheckInMethod): string {
  switch (method) {
    case "list":
      return "Guest list";
    case "manual":
      return "Code entry";
    case "camera":
      return "QR camera";
    case "device":
      return "Scanner device";
    default:
      return "Imported";
  }
}

export function roleLabel(role: UserRole): string {
  if (role === "admin") return "Admin";
  if (role === "organizer") return "Organizer";
  return "Attendee";
}

export function kindLabel(kind: AccessKind): string {
  switch (kind) {
    case "ip":
      return "IP address";
    case "email":
      return "Email address";
    case "user":
      return "Account";
    default:
      return "Bot signature";
  }
}
