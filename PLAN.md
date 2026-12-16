# Implementation Plan: Entry Ticketing Platform

This plan covers the ten follow-up items in the requested order. Nothing is implemented yet. Each phase lists the goal, dependencies, main work, and verification.

## Phase 1 — Real payments with Stripe

Goal: charge buyers for tickets and record payment state on orders.

Dependencies: none. Blocks Phases 2 and 3.

Work:
- Add `stripe` dependency and a server-side client in `lib/stripe.ts`.
- Add `payment_status`, `stripe_checkout_session_id`, `stripe_payment_intent_id` columns to `orders` (via `ensureColumn`).
- Add a checkout API that creates a Stripe Checkout Session from the cart and returns its URL.
- Add a webhook route `/api/webhooks/stripe` to mark orders paid and create tickets only after payment succeeds.
- Move ticket creation from the current immediate order flow into the webhook handler.
- Add a success/cancel page flow.
- Keep free/demo orders working for seed data.

Verification: typecheck and build pass; a test payment with Stripe test card creates an order and tickets; webhook replay is idempotent.

## Phase 2 — Send tickets and QR codes by email

Goal: deliver purchased tickets and QR codes to the buyer's inbox.

Dependencies: Phase 1.

Work:
- Add an email provider (Resend or SendGrid) and a client in `lib/email.ts`.
- Store generated QR code images or data URLs per ticket.
- Send a confirmation email on successful payment (from the webhook) with ticket details and QR codes.
- Add a resend-ticket action for users and organizers.
- Add email templates for purchase, refund, and event reminder.

Verification: a test purchase triggers one email with valid QR codes; resending works; failures are logged.

## Phase 3 — Refunds and order edits

Goal: allow cancellations, partial refunds, and seat/tier changes.

Dependencies: Phase 1 (payments). Uses Phase 2 for notifications.

Work:
- Add `refunded_cents` and `refunded_at` to orders and a `refunds` table.
- Add organizer and admin APIs to refund an order or ticket.
- Call Stripe refund API and update order/ticket status.
- Re-open sold counts on refunded tickets.
- Add buyer-facing cancellation within policy (time window, cutoff).
- Email the buyer on refund.

Verification: full and partial refunds update Stripe, DB, and sold counts; check-in rejects refunded tickets.

## Phase 4 — Automated tests

Goal: protect checkout, check-in, and blocking flows.

Dependencies: Phases 1-3 (test the new flows).

Work:
- Add a test runner (Vitest or Playwright) and scripts in `package.json`.
- Unit tests for `lib/db` mutations, fees, and sold counters.
- API tests for checkout, webhook, refund, check-in, and blocks.
- Seed a disposable test database per run (`ENTRY_DB_PATH` override).
- Add CI-friendly commands.

Verification: `npm test` runs and passes; tests run against an isolated DB.

## Phase 5 — Move to a managed database

Goal: replace local SQLite with a production-grade database and backups.

Dependencies: all schema changes from Phases 1-4 land first.

Work:
- Choose D1 (Cloudflare) or Postgres based on hosting target.
- Port `lib/db.ts` queries to the new driver; keep the same function signatures.
- Add migrations (Drizzle or raw SQL) and a migration runner.
- Add automated backups and a restore procedure.
- Update seed logic to run only in dev.

Verification: app runs against the new DB; migrations apply cleanly; backup restore tested.

## Phase 6 — Error tracking and request logging

Goal: see failures in production.

Dependencies: none, but best after Phase 5.

Work:
- Add Sentry (or equivalent) for client and server errors.
- Add structured request logging in `proxy.ts` and route handlers (method, path, status, duration).
- Redact secrets and PII in logs.
- Add a health check endpoint.

Verification: a forced error appears in Sentry; logs are readable and redacted.

## Phase 7 — Promo codes, capacity limits, and waitlist

Goal: grow revenue and handle sold-out events.

Dependencies: Phase 1 (pricing), Phase 5 (DB).

Work:
- Add `promo_codes` table with code, discount type, limits, expiry.
- Apply promo codes in checkout and validate server-side.
- Enforce per-event and per-tier capacity at checkout time.
- Add a waitlist table and join/notify flow when sold out.
- Email waitlisted buyers when tickets open up.

Verification: promo code applies and expires correctly; overselling is prevented under concurrent checkout.

## Phase 8 — Mobile-first, offline scanner

Goal: reliable door scanning on phones.

Dependencies: none (UI/UX).

Work:
- Redesign `app/scan/[token]` and `components/device-scanner.tsx` for small screens.
- Add camera permission handling and haptic/visual feedback.
- Cache ticket validation offline via service worker and sync later.
- Show offline status and queued scans.

Verification: scan flow works on a phone-sized viewport; offline scan queues and syncs when online.

## Phase 9 — Visual and accessibility review

Goal: fix UI and accessibility issues in admin and organizer screens.

Dependencies: none.

Work:
- Review all `app/admin/*` and organizer pages in the browser.
- Check contrast, focus states, keyboard navigation, and screen reader labels.
- Fix responsive layout issues.
- Document known issues and fixes.

Verification: no blocking accessibility issues; screens usable on mobile and desktop.

## Phase 10 — Organizer payouts and KYC

Goal: pay organizers for their sales.

Dependencies: Phase 1 (payments), Phase 5 (DB).

Work:
- Add Stripe Connect for organizers.
- Store connected account IDs and onboarding status.
- Calculate and transfer payouts per event or period.
- Add KYC/onboarding screens in organizer settings.
- Add admin payout oversight.

Verification: a test organizer completes onboarding and receives a test payout; admin can view payout status.

## Notes

- Phases 1, 3, and 10 touch payments and money. Do them with test mode first.
- Phase 5 should be done before heavy production use but can follow feature work.
- Keep the SQLite path working in dev until Phase 5 is complete.
