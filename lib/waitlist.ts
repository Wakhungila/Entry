import { getDb } from "@/lib/db";
import { sendEmail } from "@/lib/email";

export async function notifyWaitlist(eventId: string, eventTitle: string) {
  const db = getDb();
  const tiers = db.prepare("SELECT quantity, sold, bundle_size FROM tiers WHERE event_id = ?").all(eventId) as { quantity: number; sold: number; bundle_size: number }[];
  const capacity = tiers.reduce((s, t) => s + t.quantity * (t.bundle_size ?? 1), 0);
  const sold = tiers.reduce((s, t) => s + t.sold, 0);
  if (sold >= capacity) return;
  const rows = db.prepare("SELECT id, email, name FROM waitlist WHERE event_id = ?").all(eventId) as { id: string; email: string; name: string }[];
  for (const r of rows) {
    await sendEmail({ to: r.email, subject: `Tickets available: ${eventTitle}`, html: `<p>Hi ${r.name}, tickets are now available for ${eventTitle}.</p>` });
    db.prepare("DELETE FROM waitlist WHERE id = ?").run(r.id);
  }
}
