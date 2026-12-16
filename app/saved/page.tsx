import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { getSavedEventSummaries } from "@/lib/db";
import EventCard from "@/components/event-card";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="container" style={{ padding: "60px 0" }}>
        <h1 className="page-title">Saved events</h1>
        <p className="page-sub">Sign in to see the events you saved.</p>
        <Link href="/" className="btn btn-primary" style={{ marginTop: 16 }}>
          Back to discover
        </Link>
      </div>
    );
  }
  const events = getSavedEventSummaries(user.id);
  return (
    <div className="container" style={{ padding: "40px 0" }}>
      <h1 className="page-title" style={{ marginBottom: 8 }}>
        Saved events
      </h1>
      <p className="page-sub" style={{ marginBottom: 24 }}>
        {events.length} {events.length === 1 ? "event" : "events"} saved.
      </p>
      {events.length === 0 ? (
        <p className="page-sub">You have not saved any events yet. Tap the heart on an event to save it.</p>
      ) : (
        <div className="event-grid">
          {events.map((event, index) => (
            <EventCard key={event.id} event={event} index={index} />
          ))}
        </div>
      )}
    </div>
  );
}
