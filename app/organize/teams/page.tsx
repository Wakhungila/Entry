import type { Metadata } from "next";
import OrganizerTeams from "@/components/organizer-teams";

export const metadata: Metadata = { title: "Team" };

export default function OrganizerTeamsPage() {
  return (
    <div className="container" style={{ padding: "24px 0" }}>
      <OrganizerTeams />
    </div>
  );
}