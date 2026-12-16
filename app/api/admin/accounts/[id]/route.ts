import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { adminDeleteAccount, adminUpdateAccountRole } from "@/lib/admin";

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
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return handleRouteError(error);
  }
}
