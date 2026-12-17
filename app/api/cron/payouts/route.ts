import { NextResponse } from "next/server";
import { processPayouts } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const result = processPayouts(50);
  return NextResponse.json(result);
}

export async function POST() {
  const result = processPayouts(50);
  return NextResponse.json(result);
}