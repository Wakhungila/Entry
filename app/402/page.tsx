import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import StatusView from "@/components/status-view";

export const metadata: Metadata = { title: "402 · Payment required" };

export default function PaymentRequiredPage() {
  return (
    <StatusView
      code="402"
      eyebrow="402 · Payment required"
      title={
        <>
          This one needs <em>a ticket.</em>
        </>
      }
      copy="Payment is required for this part of Entry. Checkout runs in test mode here, so no real card is charged. Pick an event and complete a test booking to keep going."
      actions={
        <>
          <Link href="/#events" className="btn btn-primary btn-lg">
            Browse events <ArrowRight size={17} />
          </Link>
          <Link href="/" className="btn btn-secondary btn-lg">
            <ArrowLeft size={17} /> Back to discover
          </Link>
        </>
      }
      note="Test mode only. No real charges are made."
      artLabel="Admit one, once the test payment clears."
    />
  );
}
