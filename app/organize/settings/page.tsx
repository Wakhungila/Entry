import type { Metadata } from "next";
import OrganizerSettings from "@/components/organizer-settings";

export const metadata: Metadata = { title: "Organizer settings" };

export default function OrganizerSettingsPage() {
  return <OrganizerSettings />;
}
