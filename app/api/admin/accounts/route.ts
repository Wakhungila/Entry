import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { getAdminAccounts } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    return NextResponse.json(getAdminAccounts());
  } catch (error) {
    return handleRouteError(error);
  }
}
