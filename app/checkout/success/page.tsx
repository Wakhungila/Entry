"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export default function CheckoutSuccessPage() {
  const params = useSearchParams();
  const reference = params.get("reference");
  const [status, setStatus] = useState("Confirming your payment...");

  useEffect(() => {
    if (!reference) {
      setStatus("Missing reference.");
      return;
    }
    setStatus("Payment received. Your tickets will appear in My Tickets shortly.");
  }, [reference]);

  return (
    <main className="mx-auto max-w-xl px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold">Thank you</h1>
      <p className="mt-4 text-neutral-600">{status}</p>
      <a href="/tickets" className="mt-8 inline-block rounded bg-black px-4 py-2 text-white">
        View my tickets
      </a>
    </main>
  );
}
