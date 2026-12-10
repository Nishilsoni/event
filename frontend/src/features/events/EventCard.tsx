import type { Event } from '../../api/types';
import { formatInr } from '../../lib/money';
import { formatDateTime } from '../../lib/time';
import { useHasStarted } from '../../lib/useHasStarted';
import { availability } from './seats';

export function SeatBadge({ seats }: { seats: number }) {
  const state = availability(seats);
  if (state === 'sold-out') return <span className="badge badge-soldout">Sold out</span>;
  if (state === 'few') return <span className="badge badge-few">Few seats left: {seats}</span>;
  return <span className="badge">{seats} seats left</span>;
}

export function EventCard({ event, onBook }: { event: Event; onBook: () => void }) {
  const started = useHasStarted(event.startsAt);
  const soldOut = event.seatsAvailable === 0;
  const titleId = `event-${event.id}`;

  return (
    <article className="ticket" aria-labelledby={titleId}>
      <div className="ticket-main">
        <p className="ticket-meta">
          <span className="category">{event.category.toLowerCase()}</span>
          <span className="code">{event.code}</span>
        </p>
        <h2 id={titleId} className="ticket-title">
          {event.name}
        </h2>
        <p className="ticket-venue">{event.venue}</p>
        <p className="ticket-date">
          <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
        </p>
      </div>
      <div className="ticket-stub">
        <p className="price">{formatInr(event.ticketPrice)}</p>
        {started ? (
          <span className="badge badge-soldout">Started</span>
        ) : (
          <SeatBadge seats={event.seatsAvailable} />
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={started || soldOut}
          onClick={onBook}
          aria-label={`Book ${event.name}`}
        >
          {started ? 'Started' : soldOut ? 'Sold out' : 'Book'}
        </button>
      </div>
    </article>
  );
}
