import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { issueCompTickets, logAudit } from "@/lib/db";
import { clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const { id } = await context.params;
  const body = await readJsonBody(request);
  if (!body) return jsonError("Comp ticket details are missing.");
  const tierId = typeof body.tierId === "string" ? body.tierId : "";
  const quantity = typeof body.quantity === "number" ? body.quantity : Number(body.quantity);
  const attendeeName = typeof body.attendeeName === "string" && body.attendeeName.trim() ? body.attendeeName.trim() : user.name || "Comp";
  if (!tierId) return jsonError("Choose a ticket type.");
  if (!Number.isInteger(quantity) || quantity < 1) return jsonError("Choose a quantity of at least 1.");
  try {
    const result = issueCompTickets(user.id, id, tierId, quantity, attendeeName);
    logAudit({
      actorId: user.id,
      actorName: user.name,
      action: "ticket.comp.issue",
      targetType: "event",
      targetId: id,
      details: JSON.stringify({ tierId, quantity, attendeeName }),
      ip: clientIp(request),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}