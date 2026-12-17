import { NextResponse } from "next/server";
import { processDeliveryQueue } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const result = processDeliveryQueue(50);
  return NextResponse.json(result);
}

export async function POST() {
  const result = processDeliveryQueue(50);
  return NextResponse.json(result);
}