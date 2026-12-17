import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getAuditLog } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    return NextResponse.json({ entries: getAuditLog(200) });
  } catch (error) {
    return NextResponse.json({ error: "Failed to load audit log." }, { status: 500 });
  }
}
