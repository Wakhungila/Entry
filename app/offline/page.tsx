import type { Metadata } from "next";
import StatusView from "@/components/status-view";
import { OfflineActions } from "@/components/status-actions";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <StatusView
      code="OFF"
      eyebrow="Offline · No connection"
      title={
        <>
          The signal <em>left the room.</em>
        </>
      }
      copy="You are offline. Pages you already opened may still work. When the connection returns, this page will pick up where you left off."
      actions={<OfflineActions />}
      note="Tip: ticket QR codes stay in your wallet if you opened them before losing signal."
      artLabel="No signal. No panic."
    />
  );
}
