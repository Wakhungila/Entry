import Discover from "@/components/discover";
import { getPublicEventSummaries } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const events = getPublicEventSummaries();
  return <Discover events={events} />;
}
