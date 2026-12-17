import { NextResponse } from "next/server";
import { processDeliveryQueue } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const result = await processDeliveryQueue(50);
  return NextResponse.json(result);
}

export async function POST() {
  const result = await processDeliveryQueue(50);
  return NextResponse.json(result);
}