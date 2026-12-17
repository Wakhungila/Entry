import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { adminDeleteAccount, adminUpdateAccountRole } from "@/lib/admin";
import { logAudit } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Choose a role.");
  try {
    const account = adminUpdateAccountRole(id, body.role, guard.user.id);
    logAudit({ actorId: guard.user.id, actorName: guard.user.name, action: "account.role.update", targetType: "user", targetId: id, details: String(body.role ?? ""), ip: clientIp(request) });
    return NextResponse.json({ account });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  const { id } = await context.params;
  try {
    const result = adminDeleteAccount(id, guard.user.id);
    logAudit({ actorId: guard.user.id, actorName: guard.user.name, action: "account.delete", targetType: "user", targetId: id, ip: clientIp(_request) });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleRouteError(error);
  }
}
