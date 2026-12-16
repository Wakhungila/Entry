import type { Metadata } from "next";
import OrganizeOverview from "@/components/organize-overview";

export const metadata: Metadata = { title: "Organizer studio" };

export default function OrganizePage() {
  return <OrganizeOverview />;
}
