import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import StatusView from "@/components/status-view";
import { RetryAction } from "@/components/status-actions";

export const metadata: Metadata = { title: "500 · Server error" };

export default function ServerErrorPage() {
  return (
    <StatusView
      code="500"
      eyebrow="500 · Server error"
      title={
        <>
          The house lights <em>flickered.</em>
        </>
      }
      copy="Something broke on our side. No order was charged. Try again in a moment, or head back to discover."
      actions={
        <>
          <RetryAction />
          <Link href="/" className="btn btn-secondary btn-lg">
            <ArrowLeft size={17} /> Back to discover
          </Link>
        </>
      }
      note="If this keeps happening, wait a minute and try again."
      artLabel="Back in a moment. The show goes on."
    />
  );
}
