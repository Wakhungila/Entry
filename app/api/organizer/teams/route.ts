import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { addOrganizerMember, listOrganizerMembers } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const members = listOrganizerMembers(user.id);
  return NextResponse.json({ members });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in.", 401);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Member details are missing.");
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const role = typeof body.role === "string" ? body.role.trim() : "staff";
  if (!email) return jsonError("Email is required.");
  try {
    const result = addOrganizerMember(user.id, email, role);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError(error);
  }
}