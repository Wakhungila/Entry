const BASE = "https://api.paystack.co";

export function paystackMockMode(): boolean {
  return process.env.PAYSTACK_MOCK === "1" || !process.env.PAYSTACK_SECRET_KEY;
}

export function paystackConfigured(): boolean {
  if (process.env.PAYSTACK_MOCK === "1") return true;
  if (process.env.PAYSTACK_SECRET_KEY) return true;
  return process.env.NODE_ENV !== "production";
}

export function getPaystackSecret(): string {
  return process.env.PAYSTACK_SECRET_KEY ?? "";
}

export function verifyPaystackSignature(raw: string, signature: string | null): boolean {
  if (paystackMockMode()) return true;
  const secret = getPaystackSecret();
  if (!secret) return false;
  if (!signature) return false;
  const crypto = require("node:crypto");
  const hash = crypto.createHmac("sha512", secret).update(raw).digest("hex");
  const cryptoMod = require("node:crypto");
  try {
    return cryptoMod.timingSafeEqual(Buffer.from(hash), Buffer.from(signature));
  } catch {
    return false;
  }
}

export async function initializeTransaction(params: {
  email: string;
  amountCents: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
  currency?: string;
}): Promise<{ authorizationUrl: string; accessCode: string; reference: string } | null> {
  if (paystackMockMode()) {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    return {
      authorizationUrl: `${baseUrl}/checkout/success?reference=${params.reference}`,
      accessCode: `mock_${params.reference}`,
      reference: params.reference,
    };
  }
  const secret = getPaystackSecret();
  if (!secret) return null;
  const res = await fetch(`${BASE}/transaction/initialize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: params.email,
      amount: params.amountCents,
      currency: params.currency ?? "KES",
      reference: params.reference,
      callback_url: params.callbackUrl,
      metadata: params.metadata,
    }),
  });
  const json = (await res.json()) as { status: boolean; data?: { authorization_url: string; access_code: string; reference: string } };
  if (!json.status || !json.data) return null;
  return {
    authorizationUrl: json.data.authorization_url,
    accessCode: json.data.access_code,
    reference: json.data.reference,
  };
}

export async function verifyTransaction(reference: string): Promise<{ status: string; amount: number; metadata?: Record<string, unknown> } | null> {
  if (paystackMockMode()) {
    return { status: "success", amount: 0, metadata: {} };
  }
  const secret = getPaystackSecret();
  if (!secret) return null;
  const res = await fetch(`${BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const json = (await res.json()) as { status: boolean; data?: { status: string; amount: number; metadata?: Record<string, unknown> } };
  if (!json.status || !json.data) return null;
  return { status: json.data.status, amount: json.data.amount, metadata: json.data.metadata };
}

export async function refundTransaction(reference: string, amountCents: number): Promise<boolean> {
  if (paystackMockMode()) return true;
  const secret = getPaystackSecret();
  if (!secret) return false;
  const res = await fetch(`${BASE}/refund`, {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({ transaction: reference, amount: amountCents }),
  });
  const json = (await res.json()) as { status: boolean };
  return Boolean(json.status);
}
