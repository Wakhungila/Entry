import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EventDetail from "@/components/event-detail";
import { getEventDetailBySlug, getPublicEventSummaries } from "@/lib/db";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = getEventDetailBySlug(slug);
  if (!event) return { title: "Event not found" };
  return { title: event.title, description: event.tagline };
}

export default async function EventPage({ params }: PageProps) {
  const { slug } = await params;
  const event = getEventDetailBySlug(slug);
  if (!event) notFound();

  const all = getPublicEventSummaries().filter((item) => item.id !== event.id);
  const sameCategory = all.filter((item) => item.category === event.category);
  const others = all.filter((item) => item.category !== event.category);
  const related = [...sameCategory, ...others].slice(0, 3);

  return <EventDetail event={event} related={related} />;
}
