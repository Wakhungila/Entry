import type { Metadata } from "next";
import { notFound } from "next/navigation";
import EventDetail from "@/components/event-detail";
import EventReviews from "@/components/event-reviews";
import WaitlistPanel from "@/components/waitlist-panel";
import { getEventDetailBySlug, getPublicEventSummaries } from "@/lib/db";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = getEventDetailBySlug(slug);
  if (!event) return { title: "Event not found" };
  const url = `${process.env.NEXT_PUBLIC_APP_URL ?? ""}/events/${slug}`;
  return {
    title: event.title,
    description: event.tagline,
    openGraph: {
      title: event.title,
      description: event.tagline,
      type: "website",
      url,
      images: event.coverUrl ? [{ url: event.coverUrl, alt: event.title }] : [],
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description: event.tagline,
      images: event.coverUrl ? [event.coverUrl] : [],
    },
    alternates: { canonical: url },
  };
}

export default async function EventPage({ params }: PageProps) {
  const { slug } = await params;
  const event = getEventDetailBySlug(slug);
  if (!event) notFound();

  const all = getPublicEventSummaries().filter((item) => item.id !== event.id);
  const sameCategory = all.filter((item) => item.category === event.category);
  const others = all.filter((item) => item.category !== event.category);
  const related = [...sameCategory, ...others].slice(0, 3);

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.tagline,
    startDate: event.startsAt,
    endDate: event.endsAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.venue,
      address: {
        "@type": "PostalAddress",
        streetAddress: event.address,
        addressLocality: event.city,
        addressRegion: event.state,
      },
    },
    image: event.coverUrl,
    url: `${baseUrl}/events/${slug}`,
    offers: event.tiers.map((tier) => ({
      "@type": "Offer",
      name: tier.name,
      price: (tier.priceCents / 100).toFixed(2),
      priceCurrency: "KES",
      availability: tier.remaining > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      url: `${baseUrl}/events/${slug}`,
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <EventDetail event={event} related={related} />
      <div className="container">
        <EventReviews eventId={event.id} />
        {event.tiers[0]?.id ? <WaitlistPanel eventId={event.id} tierId={event.tiers[0].id} /> : null}
      </div>
    </>
  );
}
