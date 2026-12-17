import { NextResponse } from "next/server";
import { getCurrentWeather, geocodeCity } from "@/lib/weather";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const latParam = url.searchParams.get("lat");
  const lngParam = url.searchParams.get("lng");
  const city = url.searchParams.get("city");
  const state = url.searchParams.get("state");

  let lat: number | null = latParam ? Number(latParam) : null;
  let lng: number | null = lngParam ? Number(lngParam) : null;
  let place: string | null = null;

  if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) {
    if (city) {
      const geo = await geocodeCity(city, state ?? undefined);
      if (!geo) return NextResponse.json({ weather: null }, { status: 200 });
      lat = geo.lat;
      lng = geo.lng;
      place = geo.name;
    } else {
      return NextResponse.json({ error: "lat/lng or city required" }, { status: 400 });
    }
  }

  const weather = await getCurrentWeather(lat as number, lng as number);
  return NextResponse.json({ weather, place });
}
