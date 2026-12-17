import { NextResponse } from "next/server";
import { handleRouteError, jsonError } from "@/lib/api";
import { acceptTicketTransfer } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const email = url.searchParams.get("email") ?? "";
  if (!token || !email) return jsonError("Token and email are required.", 400);
  try {
    const result = acceptTicketTransfer(token, email);
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError(error);
  }
}