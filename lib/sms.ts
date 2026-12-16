const AT_USERNAME = process.env.AFRICAS_TALKING_USERNAME ?? process.env.AT_USERNAME ?? "";
const AT_API_KEY = process.env.AFRICAS_TALKING_API_KEY ?? process.env.AT_API_KEY ?? "";
const AT_SENDER = process.env.AFRICAS_TALKING_SENDER_ID ?? "";

export function smsConfigured(): boolean {
  return Boolean(AT_USERNAME && AT_API_KEY);
}

export async function sendSms(params: { to: string; message: string }): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  if (!smsConfigured()) {
    console.log("[sms] not configured; would send to", params.to, ":", params.message);
    return { ok: true, skipped: true };
  }
  try {
    const body = new URLSearchParams();
    body.set("username", AT_USERNAME);
    body.set("to", params.to);
    body.set("message", params.message);
    if (AT_SENDER) body.set("from", AT_SENDER);
    const res = await fetch("https://api.africastalking.com/version1/messaging", {
      method: "POST",
      headers: {
        apiKey: AT_API_KEY,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error("[sms] send failed", res.status, json);
      return { ok: false, error: JSON.stringify(json) };
    }
    return { ok: true };
  } catch (error) {
    console.error("[sms] send failed", error);
    return { ok: false, error: String(error) };
  }
}