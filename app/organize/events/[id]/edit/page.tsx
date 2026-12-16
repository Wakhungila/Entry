"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CalendarDays, LoaderCircle } from "lucide-react";
import AuthGate from "@/components/auth-gate";
import { useAuth } from "@/components/auth-context";
import EventForm from "@/components/event-form";
import { errorMessage } from "@/lib/http";
import type { EventDetail } from "@/lib/types";

export default function EditEventPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;
  const { user } = useAuth();
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      setEvent(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError("");
    fetch(`/api/events/${eventId}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await errorMessage(response, "Could not load this event."));
        return (await response.json()) as { event: EventDetail };
      })
      .then((data) => {
        if (alive) setEvent(data.event);
      })
      .catch((caught: unknown) => {
        if (alive) setError(caught instanceof Error ? caught.message : "Could not load this event.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [user, eventId]);

  if (!user) {
    return (
      <AuthGate
        icon={<CalendarDays size={26} />}
        eyebrow="Organizer studio"
        title={
          <>
            Put something <em>on.</em>
          </>
        }
        copy="Sign in to edit your event details, ticket types, and prices."
      />
    );
  }

  return (
    <div className="form-page">
      <div className="container">
        <Link href={`/organize/events/${eventId}`} className="crumb back-crumb">
          <ArrowLeft size={15} /> Back to event
        </Link>

        {loading ? (
          <div className="panel-loading">
            <LoaderCircle size={22} className="spin" /> Loading event…
          </div>
        ) : error || !event ? (
          <div className="panel-error" role="alert">
            <p>{error || "Event not found."}</p>
            <Link href="/organize" className="btn btn-secondary btn-sm">
              Back to organizer studio
            </Link>
          </div>
        ) : (
          <>
            <div className="page-head reveal">
              <div>
                <p className="eyebrow">Edit event</p>
                <h1 className="page-title">
                  Fine-tune <em>{event.title}.</em>
                </h1>
                <p className="page-sub">
                  Changes apply right away. Existing tickets stay valid, even if you rename a ticket
                  type or change its price.
                </p>
              </div>
            </div>
            <EventForm mode="edit" initial={event} />
          </>
        )}
      </div>
    </div>
  );
}
