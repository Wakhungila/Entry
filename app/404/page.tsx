import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import StatusView from "@/components/status-view";

export const metadata: Metadata = { title: "404 · Page not found" };

export default function NotFoundStatusPage() {
  return (
    <StatusView
      code="404"
      eyebrow="404 · Wrong door"
      title={
        <>
          This room is <em>empty.</em>
        </>
      }
      copy="The page you are looking for has moved on, sold out, or never existed in the first place."
      actions={
        <>
          <Link href="/" className="btn btn-primary btn-lg">
            <ArrowLeft size={17} /> Back to discover
          </Link>
          <Link href="/#events" className="btn btn-secondary btn-lg">
            <Compass size={17} /> Browse events
          </Link>
        </>
      }
      artLabel="Nothing behind this door tonight."
    />
  );
}
