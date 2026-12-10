import { useQuery } from '@tanstack/react-query';
import { type SubmitEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import { errorMessage } from '../../api/client';
import { eventsApi } from '../../api/endpoints';
import { CATEGORIES, type Event, type EventFilters } from '../../api/types';
import { Empty, ErrorState, Loading } from '../../components/States';
import { useToken } from '../auth/AuthContext';
import { BookDialog } from './BookDialog';
import { EventCard } from './EventCard';

const FILTER_KEYS = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice'] as const;

/** Dates in the URL are plain YYYY-MM-DD; the API wants instants, so whole local days are used. */
function toApiFilters(params: URLSearchParams): EventFilters {
  const filters: EventFilters = {};
  for (const key of FILTER_KEYS) {
    const value = params.get(key)?.trim();
    if (!value) continue;
    if (key === 'from') filters.from = new Date(`${value}T00:00:00`).toISOString();
    else if (key === 'to') filters.to = new Date(`${value}T23:59:59.999`).toISOString();
    else filters[key] = value;
  }
  return filters;
}

export function EventsPage() {
  const token = useToken();
  const [params, setParams] = useSearchParams();
  const [booking, setBooking] = useState<Event | null>(null);
  const filters = toApiFilters(params);
  const hasFilters = Object.keys(filters).length > 0;

  const events = useQuery({
    queryKey: ['events', filters],
    queryFn: () => eventsApi.list(token, filters),
  });

  // The form is uncontrolled and keyed by the URL, so Back/Forward and "Clear" reset it.
  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const next = new URLSearchParams();
    for (const key of FILTER_KEYS) {
      const value = data.get(key);
      if (typeof value === 'string' && value.trim() !== '') next.set(key, value.trim());
    }
    setParams(next);
  };

  return (
    <section aria-labelledby="events-title">
      <div className="page-head">
        <h1 id="events-title" className="page-title">
          Upcoming events
        </h1>
      </div>

      <form key={params.toString()} role="search" className="filters" onSubmit={onSubmit}>
        <label className="field">
          <span className="field-label">Name</span>
          <input className="input" name="name" defaultValue={params.get('name') ?? ''} />
        </label>
        <label className="field">
          <span className="field-label">Venue</span>
          <input className="input" name="venue" defaultValue={params.get('venue') ?? ''} />
        </label>
        <label className="field">
          <span className="field-label">Category</span>
          <select className="input" name="category" defaultValue={params.get('category') ?? ''}>
            <option value="">Any</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0) + c.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">From</span>
          <input
            className="input"
            type="date"
            name="from"
            defaultValue={params.get('from') ?? ''}
          />
        </label>
        <label className="field">
          <span className="field-label">To</span>
          <input className="input" type="date" name="to" defaultValue={params.get('to') ?? ''} />
        </label>
        <label className="field">
          <span className="field-label">Min price (₹)</span>
          <input
            className="input"
            inputMode="decimal"
            name="minPrice"
            defaultValue={params.get('minPrice') ?? ''}
          />
        </label>
        <label className="field">
          <span className="field-label">Max price (₹)</span>
          <input
            className="input"
            inputMode="decimal"
            name="maxPrice"
            defaultValue={params.get('maxPrice') ?? ''}
          />
        </label>
        <div className="filters-actions">
          <button type="submit" className="btn btn-primary">
            Search
          </button>
          {hasFilters && (
            <button type="button" className="btn btn-secondary" onClick={() => setParams({})}>
              Clear filters
            </button>
          )}
        </div>
      </form>

      {events.isPending ? (
        <Loading label="Loading events…" />
      ) : events.isError ? (
        <ErrorState message={errorMessage(events.error)} onRetry={() => void events.refetch()} />
      ) : events.data.events.length === 0 ? (
        <Empty title={hasFilters ? 'No events match these filters.' : 'No upcoming events yet.'}>
          {hasFilters && (
            <button type="button" className="btn btn-secondary" onClick={() => setParams({})}>
              Clear filters
            </button>
          )}
        </Empty>
      ) : (
        <ul className="event-grid" aria-label="Events">
          {events.data.events.map((event) => (
            <li key={event.id}>
              <EventCard event={event} onBook={() => setBooking(event)} />
            </li>
          ))}
        </ul>
      )}

      {booking && <BookDialog event={booking} onClose={() => setBooking(null)} />}
    </section>
  );
}
