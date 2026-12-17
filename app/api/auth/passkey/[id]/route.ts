import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { deletePasskey } from "@/lib/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage passkeys.", 401);
  const { id } = await context.params;
  deletePasskey(id, user.id);
  return NextResponse.json({ ok: true });
}
