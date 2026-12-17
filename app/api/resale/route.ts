import { NextResponse } from "next/server";
import { listResaleListings } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const listings = listResaleListings();
  return NextResponse.json({ listings });
}