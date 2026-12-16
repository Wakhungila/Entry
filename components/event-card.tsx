import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowUpRight, MapPin } from "lucide-react";
import SavedButton from "@/components/saved-button";
import {
  formatDateParts,
  formatShortDate,
  formatTime,
  money,
} from "@/lib/format";
import type { EventSummary } from "@/lib/types";

type EventCardProps = {
  event: EventSummary;
  index?: number;
  basePath?: string;
};

export default function EventCard({ event, index = 0, basePath = "/events" }: EventCardProps) {
  const date = formatDateParts(event.startsAt, event.timezone);
  const lowStock = !event.soldOut && event.remaining <= 20;
  const style = {
    "--i": index,
    "--accent": event.accent,
  } as CSSProperties;

  return (
    <Link href={`${basePath}/${event.slug}`} className="event-card reveal" style={style}>
      <div className="event-media">
        <Image
          src={event.coverUrl}
          alt=""
          fill
          sizes="(max-width: 700px) 100vw, (max-width: 1040px) 50vw, 33vw"
          className="cover-img"
        />
        <div className="event-badge" aria-label={`${date.month} ${date.day}`}>
          <span>{date.month}</span>
          <strong>{date.day}</strong>
        </div>
        {event.soldOut ? (
          <span className="badge badge-sold">Sold out</span>
        ) : lowStock ? (
          <span className="badge badge-few">Few left</span>
        ) : null}
        <SavedButton eventId={event.id} />
        <span className="event-arrow" aria-hidden="true">
          <ArrowUpRight size={20} />
        </span>
      </div>
      <div className="event-info">
        <div className="event-meta">
          <span className="event-cat">
            <i style={{ background: event.accent }} />
            {event.category}
          </span>
          <span>
            {formatShortDate(event.startsAt, event.timezone)} · {formatTime(event.startsAt, event.timezone)}
          </span>
        </div>
        <h3>{event.title}</h3>
        <div className="event-foot">
          <span>
            <MapPin size={14} />
            {event.venue}, {event.city}
          </span>
          <span className="event-price">
            {event.soldOut ? "Sold out" : event.minPriceCents === 0 ? "Free" : `From ${money(event.minPriceCents)}`}
          </span>
        </div>
      </div>
    </Link>
  );
}
