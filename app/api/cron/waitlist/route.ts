import { NextResponse } from "next/server";
import { processWaitlist } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(processWaitlist(50));
}

export async function POST() {
  return NextResponse.json(processWaitlist(50));
}