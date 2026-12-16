import { NextResponse } from "next/server";
import { handleRouteError, jsonError, readJsonBody } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getOrganizerProfile, updateOrganizerProfile } from "@/lib/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage your organizer profile.", 401);
  const profile = getOrganizerProfile(user.id);
  if (!profile) return jsonError("Account not found.", 404);
  return NextResponse.json({ profile });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to manage your organizer profile.", 401);
  const body = await readJsonBody(request);
  if (!body) return jsonError("Profile details are missing.");
  try {
    const profile = updateOrganizerProfile(user.id, body);
    return NextResponse.json({ profile });
  } catch (error) {
    return handleRouteError(error);
  }
}
