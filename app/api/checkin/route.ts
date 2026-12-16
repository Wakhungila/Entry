import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { checkInTicket } from "@/lib/db";

export const runtime = "nodejs";

const SOURCES = ["list", "manual", "camera"] as const;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to check in guests.", 401);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Enter a ticket code.");
  const eventId = typeof body.eventId === "string" ? body.eventId : "";
  const code = typeof body.code === "string" ? body.code : "";
  const source = SOURCES.includes(body.source as (typeof SOURCES)[number]) ? (body.source as (typeof SOURCES)[number]) : "manual";
  if (!eventId) return jsonError("Choose an event.");
  if (!code.trim()) return NextResponse.json({ status: "invalid", message: "Enter a ticket code." });

  const result = checkInTicket(code, eventId, user.id, { method: source, operatorId: user.id });
  return NextResponse.json(result);
}
