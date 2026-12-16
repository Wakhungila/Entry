import { jsonError } from "@/lib/api";
import { getSessionUser } from "@/lib/auth";
import { getTicketForCalendar } from "@/lib/db";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

function icsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export async function GET(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return jsonError("Sign in to add this ticket to your calendar.", 401);
  const { id } = await context.params;
  const result = getTicketForCalendar(id, user.id);
  if (!result) return jsonError("Ticket not found.", 404);
  const { ticket, event } = result;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Entry//Tickets//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${ticket.id}@entry.tickets`,
    `DTSTAMP:${icsDate(new Date().toISOString())}`,
    `DTSTART:${icsDate(event.startsAt)}`,
    `DTEND:${icsDate(event.endsAt)}`,
    `SUMMARY:${icsText(event.title)}`,
    `LOCATION:${icsText(`${event.venue}, ${event.address}, ${event.city}, ${event.state}`)}`,
    `DESCRIPTION:${icsText(`${ticket.tierName} · Ticket ${ticket.code}\nPresent your QR code at the door.`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  const filename = `${event.slug}-${ticket.code}.ics`;
  return new Response(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
