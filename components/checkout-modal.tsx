"use client";

import { useEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CreditCard,
  FlaskConical,
  LoaderCircle,
  Lock,
  ShieldCheck,
  Ticket,
} from "lucide-react";
import AuthPanel from "@/components/auth-panel";
import { useAuth, type AuthMode } from "@/components/auth-context";
import Modal from "@/components/modal";
import { errorMessage } from "@/lib/http";
import { feeFor, money } from "@/lib/format";
import type { EventDetail, OrderConfirmation, TicketTier } from "@/lib/types";

export type CheckoutLine = { tier: TicketTier; quantity: number };

type CheckoutModalProps = {
  open: boolean;
  onClose: () => void;
  event: EventDetail;
  lines: CheckoutLine[];
  onOrderComplete: () => void;
};

type Step = "auth" | "details" | "success";

function formatCard(value: string): string {
  return value
    .replace(/\D/g, "")
    .slice(0, 16)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function formatExpiry(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function defaultExpiry(): string {
  const year = (new Date().getFullYear() + 3) % 100;
  return `12/${String(year).padStart(2, "0")}`;
}

export default function CheckoutModal({ open, onClose, event, lines, onOrderComplete }: CheckoutModalProps) {
  const { user } = useAuth();
  const [step, setStep] = useState<Step>("auth");
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("4242 4242 4242 4242");
  const [expiry, setExpiry] = useState(defaultExpiry);
  const [cvc, setCvc] = useState("123");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<OrderConfirmation | null>(null);
  const [merchItems, setMerchItems] = useState<{ id: string; name: string; price_cents: number; stock: number }[]>([]);
  const [merchQty, setMerchQty] = useState<Record<string, number>>({});
  const [donationCents, setDonationCents] = useState(0);

  const subtotal = lines.reduce((sum, line) => sum + line.tier.priceCents * line.quantity, 0);
  const merchSubtotal = merchItems.reduce((sum, m) => sum + m.price_cents * (merchQty[m.id] ?? 0), 0);
  const fee = feeFor(subtotal + merchSubtotal);
  const total = subtotal + merchSubtotal + donationCents + fee;
  const ticketCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  useEffect(() => {
    if (!open) return;
    setStep(user ? "details" : "auth");
    setAuthMode("signin");
    setError("");
    setBusy(false);
    setOrder(null);
    setMerchQty({});
    setDonationCents(0);
    if (open) {
      fetch(`/api/events/${event.id}/merch`)
        .then((r) => r.json())
        .then((d) => setMerchItems(d.items ?? []))
        .catch(() => setMerchItems([]));
    }
    // Only reset when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!user) return;
    setBuyerName((current) => current || user.name);
    setBuyerEmail((current) => current || user.email);
    setCardName((current) => current || user.name);
    if (open) {
      setStep((current) => (current === "auth" ? "details" : current));
    }
  }, [user, open]);

  function handleClose() {
    if (order) onOrderComplete();
    onClose();
  }

  async function handlePay(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (busy) return;
    setError("");

    if (buyerName.trim().length < 2) {
      setError("Enter the ticket holder's full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(buyerEmail.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (cardName.trim().length < 2) {
      setError("Enter the name on the card.");
      return;
    }
    if (cardNumber.replace(/\D/g, "").length !== 16) {
      setError("Enter a 16-digit card number. The test card is pre-filled for you.");
      return;
    }
    const expiryMatch = expiry.match(/^(\d{2})\/(\d{2})$/);
    if (!expiryMatch || Number(expiryMatch[1]) < 1 || Number(expiryMatch[1]) > 12) {
      setError("Enter the expiry date as MM/YY.");
      return;
    }
    const expiryDate = new Date(2000 + Number(expiryMatch[2]), Number(expiryMatch[1]), 1);
    if (expiryDate.getTime() <= Date.now()) {
      setError("That expiry date has passed. Use a future date.");
      return;
    }
    if (!/^\d{3,4}$/.test(cvc)) {
      setError("Enter the 3 or 4 digit security code.");
      return;
    }

    setBusy(true);
    try {
      // Prefer real Stripe checkout when configured.
      const paymentResponse = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          items: lines.map((line) => ({ tierId: line.tier.id, quantity: line.quantity })),
          merch: merchItems
            .filter((m) => (merchQty[m.id] ?? 0) > 0)
            .map((m) => ({ merchItemId: m.id, quantity: merchQty[m.id] })),
          donationCents,
        }),
      });
      if (paymentResponse.status === 401) {
        setStep("auth");
        return;
      }
      if (paymentResponse.ok) {
        const data = (await paymentResponse.json()) as { url?: string };
        if (data.url) {
          window.location.href = data.url;
          return;
        }
      }
      // Fall back to demo order flow if payments are not configured.
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          items: lines.map((line) => ({ tierId: line.tier.id, quantity: line.quantity })),
          merch: merchItems
            .filter((m) => (merchQty[m.id] ?? 0) > 0)
            .map((m) => ({ merchItemId: m.id, quantity: merchQty[m.id] })),
          donationCents,
        }),
      });
      if (response.status === 401) {
        setStep("auth");
        return;
      }
      if (!response.ok) {
        setError(await errorMessage(response, "Could not complete your order."));
        return;
      }
      const data = (await response.json()) as { order: OrderConfirmation };
      setOrder(data.order);
      setStep("success");
    } catch {
      setError("The network dropped. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Checkout" size={step === "success" ? "md" : "lg"}>
      {step === "auth" ? (
        <div className="checkout checkout-auth-view">
          <div className="checkout-head">
            <p className="eyebrow">Checkout</p>
            <h2>
              First, who&apos;s <em>coming?</em>
            </h2>
            <p>
              {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"} for {event.title} ·{" "}
              {money(total)} with fees.
            </p>
          </div>
          <AuthPanel
            mode={authMode}
            onModeChange={setAuthMode}
            heading="Sign in to keep your tickets."
            sub="Your selection stays right here. New here? Make an account in one step, or try the demo."
            showAdminDemo={false}
            onSuccess={() => setStep("details")}
          />
        </div>
      ) : null}

      {step === "details" ? (
        <div className="checkout">
          <div className="checkout-head">
            <p className="eyebrow">Checkout</p>
            <h2>
              Almost <em>yours.</em>
            </h2>
            <p>One last look. Your tickets land in your wallet as soon as you finish.</p>
          </div>

          <div className="checkout-summary">
            <div className="summary-event">
              <div className="summary-thumb">
                <Image src={event.coverUrl} alt="" fill sizes="64px" className="cover-img" />
              </div>
              <div>
                <strong>{event.title}</strong>
                <span>
                  {event.venue} · {event.city}
                </span>
              </div>
            </div>
            <div className="summary-lines">
              {lines.map((line) => (
                <div className="summary-row" key={line.tier.id}>
                  <span>
                    {line.quantity} × {line.tier.name}
                  </span>
                  <span>{money(line.tier.priceCents * line.quantity)}</span>
                </div>
              ))}
              <div className="summary-row">
                <span>Service fee (5%)</span>
                <span>{money(fee)}</span>
              </div>
            </div>
                          {merchItems.length > 0 ? (
                <div className="summary-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                  <span style={{ fontWeight: 600 }}>Merch & add-ons</span>
                  {merchItems.map((m) => (
                    <div key={m.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>
                        {m.name} · {money(m.price_cents)}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={m.stock}
                        value={merchQty[m.id] ?? 0}
                        onChange={(e) => setMerchQty((q) => ({ ...q, [m.id]: Math.max(0, Math.min(m.stock, Number(e.target.value) || 0)) }))}
                        style={{ width: 60 }}
                      />
                    </div>
                  ))}
                </div>
              ) : null}
              <div className="summary-row" style={{ alignItems: "center" }}>
                <span>Donation / tip (optional)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={donationCents / 100}
                  onChange={(e) => setDonationCents(Math.max(0, Math.round((Number(e.target.value) || 0) * 100)))}
                  style={{ width: 100 }}
                />
              </div>
              <div className="summary-row total">
                <span>Total</span>
                <span>{money(total)}</span>
              </div>
          </div>

          <div className="test-notice">
            <FlaskConical size={17} aria-hidden="true" />
            <p>
              <strong>Test checkout.</strong> No card is charged and no card data leaves this page.
              The fields are pre-filled so you can try the whole flow.
            </p>
          </div>

          <form className="checkout-form" onSubmit={handlePay} noValidate>
            <div className="checkout-section-title">Contact details</div>
            <div className="field-grid two">
              <label className="field">
                <span>Full name</span>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(changeEvent) => setBuyerName(changeEvent.target.value)}
                  autoComplete="name"
                  data-autofocus
                />
              </label>
              <label className="field">
                <span>Email address</span>
                <input
                  type="email"
                  value={buyerEmail}
                  onChange={(changeEvent) => setBuyerEmail(changeEvent.target.value)}
                  autoComplete="email"
                />
              </label>
            </div>

            <div className="checkout-section-title">
              Card details <span className="test-chip">Test card</span>
            </div>
            <label className="field">
              <span>Card number</span>
              <div className="input-icon">
                <CreditCard size={17} aria-hidden="true" />
                <input
                  type="text"
                  inputMode="numeric"
                  value={cardNumber}
                  onChange={(changeEvent) => setCardNumber(formatCard(changeEvent.target.value))}
                  autoComplete="cc-number"
                  placeholder="4242 4242 4242 4242"
                />
              </div>
            </label>
            <div className="field-grid two">
              <label className="field">
                <span>Expiry</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={expiry}
                  onChange={(changeEvent) => setExpiry(formatExpiry(changeEvent.target.value))}
                  autoComplete="cc-exp"
                  placeholder="MM/YY"
                />
              </label>
              <label className="field">
                <span>Security code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cvc}
                  onChange={(changeEvent) => setCvc(changeEvent.target.value.replace(/\D/g, "").slice(0, 4))}
                  autoComplete="cc-csc"
                  placeholder="CVC"
                />
              </label>
            </div>
            <label className="field">
              <span>Name on card</span>
              <input
                type="text"
                value={cardName}
                onChange={(changeEvent) => setCardName(changeEvent.target.value)}
                autoComplete="cc-name"
              />
            </label>

            {error ? (
              <div className="form-error" role="alert">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Reserving your tickets…
                </>
              ) : (
                <>
                  <Lock size={17} /> Complete order · {money(total)}
                </>
              )}
            </button>
            <p className="checkout-fineprint">
              <ShieldCheck size={14} /> Demo payment step. Nothing is charged.
            </p>
          </form>
        </div>
      ) : null}

      {step === "success" && order ? (
        <div className="checkout-success">
          <div className="success-mark">
            <Check size={30} strokeWidth={2.6} />
          </div>
          <p className="eyebrow">Order confirmed</p>
          <h2>
            You&apos;re <em>in.</em>
          </h2>
          <p className="success-sub">
            {order.tickets.length} {order.tickets.length === 1 ? "ticket" : "tickets"} for{" "}
            {event.title}. Order {order.reference}.
          </p>

          <div className="success-tickets">
            {order.tickets.map((ticket) => (
              <div className="success-ticket" key={ticket.id}>
                <div>
                  <span>{ticket.tierName}</span>
                  <strong>{ticket.attendeeName}</strong>
                </div>
                <code>{ticket.code}</code>
              </div>
            ))}
          </div>

          <div className="success-total">
            <span>Total · test order</span>
            <strong>{money(order.totalCents)}</strong>
          </div>

          <div className="success-actions">
            <Link
              href="/tickets"
              className="btn btn-primary btn-lg"
              onClick={() => {
                onOrderComplete();
                onClose();
              }}
            >
              <Ticket size={18} /> View my tickets
            </Link>
            <button type="button" className="btn btn-secondary btn-lg" onClick={handleClose}>
              Done
            </button>
          </div>
          <p className="success-note">Your tickets are saved in your wallet. Show the QR code at the door.</p>
        </div>
      ) : null}
    </Modal>
  );
}
