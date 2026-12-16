"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays } from "lucide-react";
import AuthGate from "@/components/auth-gate";
import { useAuth } from "@/components/auth-context";
import EventForm from "@/components/event-form";

export default function NewEventPage() {
  const { user } = useAuth();
  const gate = useMemo(
    () => (
      <AuthGate
        icon={<CalendarDays size={26} />}
        eyebrow="Organizer studio"
        title={
          <>
            Put something <em>on.</em>
          </>
        }
        copy="Sign in to create an event, set your ticket types, and publish it to Discover."
      />
    ),
    [],
  );

  if (!user) return gate;

  return (
    <div className="form-page">
      <div className="container">
        <Link href="/organize" className="crumb back-crumb">
          <ArrowLeft size={15} /> Organizer studio
        </Link>
        <div className="page-head reveal">
          <div>
            <p className="eyebrow">New event</p>
            <h1 className="page-title">
              Put something <em>on.</em>
            </h1>
            <p className="page-sub">
              Three short steps: the idea, the room, and the tickets. Drafts are private until you publish.
            </p>
          </div>
        </div>
        <EventForm mode="create" />
      </div>
    </div>
  );
}
