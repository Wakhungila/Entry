import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { createAccessRule, getClientIp, listAccessRules, listBlockHits } from "@/lib/access";
import { logAudit } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  try {
    return NextResponse.json({
      rules: listAccessRules(),
      hits: listBlockHits(),
      currentIp: getClientIp(request.headers),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter a rule to add.");
  try {
    const rule = createAccessRule(body, guard.user, request.headers);
    logAudit({ actorId: guard.user.id, actorName: guard.user.name, action: "access.rule.create", targetType: "access_rule", targetId: rule.id, details: JSON.stringify(body), ip: getClientIp(request.headers) });
    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}
