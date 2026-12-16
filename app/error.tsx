"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import StatusView from "@/components/status-view";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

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
          <button type="button" className="btn btn-primary btn-lg" onClick={() => retry()}>
            <RefreshCw size={17} /> Try again
          </button>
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
