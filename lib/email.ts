import { logDelivery, updateDelivery } from "@/lib/db";

const SENDY_API_URL = (process.env.SENDY_API_URL ?? "https://sendy.cloud/api/v1").replace(/\/$/, "");
const SENDY_API_KEY = process.env.SENDY_API_KEY ?? "";

export function emailConfigured(): boolean {
  return Boolean(SENDY_API_KEY);
}

export async function sendEmail(params: { to: string; subject: string; html: string; attachments?: { filename: string; content: string }[] }) {
  if (!SENDY_API_KEY) {
    console.log("[email] not configured; skipping email to", params.to);
    const id = logDelivery({ channel: "email", recipient: params.to, subject: params.subject, status: "skipped" });
    return { skipped: true, deliveryId: id };
  }
  const body: Record<string, unknown> = {
    to: params.to,
    subject: params.subject,
    html: params.html,
  };
  if (params.attachments?.length) {
    body.attachments = params.attachments.map((a) => ({
      filename: a.filename,
      content: a.content,
      content_type: "image/png",
    }));
  }
  try {
    const res = await fetch(`${SENDY_API_URL}/emails/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SENDY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    const deliveryId = logDelivery({ channel: "email", recipient: params.to, subject: params.subject, status: res.ok ? "sent" : "failed", error: res.ok ? undefined : JSON.stringify(json) });
    if (!res.ok) {
      console.error("[email] send failed", res.status, json);
      return { ok: false, error: JSON.stringify(json), deliveryId };
    }
    return { ok: true, id: (json as { id?: string })?.id, deliveryId };
  } catch (error) {
    console.error("[email] send failed", error);
    const deliveryId = logDelivery({ channel: "email", recipient: params.to, subject: params.subject, status: "failed", error: String(error) });
    return { ok: false, error: String(error), deliveryId };
  }
}

export async function sendTicketEmail(params: {
  to: string;
  buyerName: string;
  eventTitle: string;
  eventStartsAt: string;
  venue: string;
  reference: string;
  tickets: { code: string; tierName: string }[];
}) {
  const lines = params.tickets.map((t) => `${t.tierName} — ${t.code}`).join("\n");
  const html = `
    <h2>Hi ${escape(params.buyerName)},</h2>
    <p>Here are your tickets for <strong>${escape(params.eventTitle)}</strong>.</p>
    <p>${escape(new Date(params.eventStartsAt).toLocaleString())} · ${escape(params.venue)}</p>
    <p>Order reference: ${escape(params.reference)}</p>
    <pre>${escape(lines)}</pre>
    <p>Show the QR code or ticket code at the door.</p>
  `;
  const attachments: { filename: string; content: string }[] = [];
  // QR generation optional; skip if qrcode not available.
  try {
    const QRCode = await import("qrcode");
    for (const t of params.tickets) {
      const buf = await QRCode.default.toBuffer(t.code, { type: "png", width: 256, margin: 1 });
      attachments.push({ filename: `ticket-${t.code}.png`, content: buf.toString("base64") });
    }
  } catch {
    // ignore
  }
  return sendEmail({ to: params.to, subject: `Your tickets for ${params.eventTitle}`, html, attachments });
}

export async function sendOtpEmail(params: { to: string; code: string }) {
  const html = `<p>Your Entry sign-in code is <strong>${escape(params.code)}</strong>.</p><p>It expires in 5 minutes. Never share it with anyone.</p>`;
  return sendEmail({ to: params.to, subject: "Your Entry sign-in code", html });
}

export async function sendRefundEmail(params: { to: string; buyerName: string; eventTitle: string; amountCents: number }) {
  const html = `<p>Hi ${escape(params.buyerName)},</p><p>A refund of $${(params.amountCents / 100).toFixed(2)} has been issued for ${escape(params.eventTitle)}.</p>`;
  return sendEmail({ to: params.to, subject: `Refund for ${params.eventTitle}`, html });
}

function escape(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
