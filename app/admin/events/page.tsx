import type { Metadata } from "next";
import AdminEvents from "@/components/admin/admin-events";

export const metadata: Metadata = { title: "Events" };

type PageProps = { searchParams: Promise<{ organizer?: string | string[] }> };

export default async function AdminEventsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const organizer = Array.isArray(params.organizer) ? params.organizer[0] : params.organizer;
  return <AdminEvents initialOrganizer={organizer ?? ""} />;
}
