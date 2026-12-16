import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { requireAdminApi } from "@/lib/auth";
import { deleteAccessRule } from "@/lib/access";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const guard = await requireAdminApi();
  if (guard.error) return guard.error;
  const { id } = await context.params;
  try {
    const removed = deleteAccessRule(id);
    if (!removed) return jsonError("Rule not found.", 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
