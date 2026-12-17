import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return jsonError("Admin only.", 403);
  const rows = getDb().prepare("SELECT id, name, email, kyc_status FROM users WHERE role = 'organizer'").all();
  return NextResponse.json({ users: rows });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") return jsonError("Admin only.", 403);
  const body = await readJsonBody(request);
  const userId = typeof body?.userId === "string" ? body.userId : "";
  const status = typeof body?.status === "string" ? body.status : "";
  if (!userId || !["pending", "approved", "rejected"].includes(status)) return jsonError("Invalid input.", 400);
  getDb().prepare("UPDATE users SET kyc_status = ? WHERE id = ?").run(status, userId);
  return NextResponse.json({ ok: true });
}