import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { getAuditLog } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const offset = Number(url.searchParams.get("offset") ?? "0");
    const page = getAuditLog({ limit, offset });
    return NextResponse.json(page);
  } catch (error) {
    return NextResponse.json({ error: "Failed to load audit log." }, { status: 500 });
  }
}