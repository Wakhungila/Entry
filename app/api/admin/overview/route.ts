import { NextResponse } from "next/server";
import { handleRouteError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { getClientIp } from "@/lib/access";
import { getAdminOverview } from "@/lib/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    return NextResponse.json(getAdminOverview(getClientIp(request.headers)));
  } catch (error) {
    return handleRouteError(error);
  }
}
