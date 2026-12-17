import { NextResponse } from "next/server";
import { getEventDetailById } from "@/lib/db";

export const runtime = "nodejs";

function toIcsDate(iso: string, timeZone: string): string {
  const d = new Date(iso);
  // Convert to UTC ICS format (Z)
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const event = getEventDetailById(id);
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });

  const start = toIcsDate(event.startsAt, event.timezone);
  const end = toIcsDate(event.endsAt, event.timezone);
  const uid = `${event.id}@entry`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Entry//Event//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${toIcsDate(new Date().toISOString(), "UTC")}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${event.title.replace(/,/g, "\\,")}`,
    `DESCRIPTION:${(event.tagline || "").replace(/,/g, "\\,")}`,
    `LOCATION:${[event.venue, event.address, event.city, event.state].filter(Boolean).join(", ").replace(/,/g, "\\,")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const body = lines.join("\r\n");
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${event.slug}.ics"`,
    },
  });
}
