import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Ticket } from "lucide-react";
import StatusView from "@/components/status-view";
import AdminSignInButton from "@/components/admin-sign-in-button";

export const metadata: Metadata = { title: "403 · Access denied" };

export default function ForbiddenPage() {
  return (
    <StatusView
      code="403"
      eyebrow="403 · Access denied"
      title={
        <>
          This door is <em>not yours.</em>
        </>
      }
      copy="Your account does not have access to this area. If you think this is a mistake, contact the organizer or the site admin."
      actions={
        <>
          <Link href="/" className="btn btn-primary btn-lg">
            <ArrowLeft size={17} /> Back to discover
          </Link>
          <Link href="/tickets" className="btn btn-secondary btn-lg">
            <Ticket size={17} /> My tickets
          </Link>
          <AdminSignInButton className="btn btn-secondary btn-lg" />
        </>
      }
      note="Organizers can manage their own events from the organizer studio. The admin desk needs an admin account."
      artLabel="Wrong wristband. Try the other door."
    />
  );
}
