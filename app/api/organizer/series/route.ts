import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { createEventSeries, getEventSeries } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  return NextResponse.json({ series: getEventSeries(user.id) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter series details.");
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const rrule = typeof body.rrule === "string" ? body.rrule.trim() : "";
  if (!title) return jsonError("Enter a title.");
  const id = createEventSeries(user.id, title, rrule);
  return NextResponse.json({ id }, { status: 201 });
}
