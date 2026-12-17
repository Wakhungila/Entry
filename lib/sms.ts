import { logDelivery } from "@/lib/db";

const MS_TOKEN = process.env.MOBILESASA_TOKEN ?? process.env.MOBILESASA_API_TOKEN ?? "";
const MS_SENDER = process.env.MOBILESASA_SENDER_ID ?? "MOBILESASA";

export function smsConfigured(): boolean {
  return Boolean(MS_TOKEN);
}

export async function sendSms(params: { to: string; message: string }): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  if (!smsConfigured()) {
    console.log("[sms] not configured; would send to", params.to, ":", params.message);
    logDelivery({ channel: "sms", recipient: params.to, subject: params.message.slice(0, 80), status: "skipped" });
    return { ok: true, skipped: true };
  }
  try {
    const res = await fetch("https://api.mobilesasa.com/v1/send/message", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${MS_TOKEN}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        senderID: MS_SENDER,
        phone: params.to,
        message: params.message,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; responseCode?: string };
    if (!res.ok || json.status === false) {
      console.error("[sms] send failed", res.status, json);
      logDelivery({ channel: "sms", recipient: params.to, subject: params.message.slice(0, 80), status: "failed", error: json.message ?? JSON.stringify(json) });
      return { ok: false, error: json.message ?? JSON.stringify(json) };
    }
    logDelivery({ channel: "sms", recipient: params.to, subject: params.message.slice(0, 80), status: "sent" });
    return { ok: true };
  } catch (error) {
    console.error("[sms] send failed", error);
    logDelivery({ channel: "sms", recipient: params.to, subject: params.message.slice(0, 80), status: "failed", error: String(error) });
    return { ok: false, error: String(error) };
  }
}
