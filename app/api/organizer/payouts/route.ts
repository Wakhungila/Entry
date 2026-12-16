import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const row = getDb().prepare("SELECT paystack_subaccount_code, kyc_status FROM users WHERE id = ?").get(user.id) as
    | { paystack_subaccount_code: string; kyc_status: string }
    | undefined;
  return NextResponse.json({ subaccountCode: row?.paystack_subaccount_code ?? "", kycStatus: row?.kyc_status ?? "pending" });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to continue.", 401);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Missing details.");
  const subaccountCode = typeof body.subaccountCode === "string" ? body.subaccountCode.trim() : "";
  const kycStatus = typeof body.kycStatus === "string" ? body.kycStatus.trim() : "pending";
  getDb().prepare("UPDATE users SET paystack_subaccount_code = ?, kyc_status = ? WHERE id = ?").run(subaccountCode, kycStatus, user.id);
  return NextResponse.json({ ok: true });
}
