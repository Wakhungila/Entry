import type { Metadata } from "next";
import ManageEvent from "@/components/manage-event";

export const metadata: Metadata = { title: "Manage event" };

export default function ManageEventPage() {
  return <ManageEvent />;
}
