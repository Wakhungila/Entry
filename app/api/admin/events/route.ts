import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { getAdminEvents } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    return NextResponse.json({ events: getAdminEvents() });
  } catch (error) {
    return handleRouteError(error);
  }
}
