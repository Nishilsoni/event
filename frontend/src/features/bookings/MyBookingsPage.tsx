import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../api/client';
import { bookingsApi } from '../../api/endpoints';
import type { Booking } from '../../api/types';
import { Dialog } from '../../components/Dialog';
import { Empty, ErrorState, FormError, Loading } from '../../components/States';
import { formatInr } from '../../lib/money';
import { formatDateTime } from '../../lib/time';
import { useHasStarted } from '../../lib/useHasStarted';
import { useToken } from '../auth/AuthContext';

function BookingRow({ booking, onCancel }: { booking: Booking; onCancel: () => void }) {
  const started = useHasStarted(booking.event.startsAt);
  const cancellable = booking.status === 'CONFIRMED' && !started && !booking.event.deleted;
  const titleId = `booking-${booking.id}`;

  return (
    <article className="ticket" aria-labelledby={titleId}>
      <div className="ticket-main">
        <p className="ticket-meta">
          <span className="category">{booking.event.category.toLowerCase()}</span>
          <span className="code">{booking.event.code}</span>
        </p>
        <h2 id={titleId} className="ticket-title">
          {booking.event.name}
        </h2>
        <p className="ticket-venue">{booking.event.venue}</p>
        <p className="ticket-date">
          <time dateTime={booking.event.startsAt}>{formatDateTime(booking.event.startsAt)}</time>
        </p>
        <p className="muted small">Booked {formatDateTime(booking.bookedAt)}</p>
      </div>
      <div className="ticket-stub">
        <p className="price">{formatInr(booking.totalPrice)}</p>
        <p className="muted small">
          {booking.tickets} × {formatInr(booking.unitPrice)}
        </p>
        {booking.status === 'CANCELLED' ? (
          <span className="badge badge-soldout">
            Cancelled{booking.event.deleted ? ' (event removed)' : ''}
          </span>
        ) : started ? (
          <span className="badge">Event started</span>
        ) : (
          <span className="badge badge-ok">Confirmed</span>
        )}
        {cancellable && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel booking
          </button>
        )}
      </div>
    </article>
  );
}

export function MyBookingsPage() {
  const token = useToken();
  const queryClient = useQueryClient();
  const [cancelling, setCancelling] = useState<Booking | null>(null);

  const bookings = useQuery({
    queryKey: ['bookings', 'me'],
    queryFn: () => bookingsApi.mine(token),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => bookingsApi.cancel(token, id),
    onSuccess: () => setCancelling(null),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });

  return (
    <section aria-labelledby="bookings-title">
      <div className="page-head">
        <h1 id="bookings-title" className="page-title">
          My bookings
        </h1>
      </div>
      {bookings.isPending ? (
        <Loading label="Loading your bookings…" />
      ) : bookings.isError ? (
        <ErrorState
          message={errorMessage(bookings.error)}
          onRetry={() => void bookings.refetch()}
        />
      ) : bookings.data.bookings.length === 0 ? (
        <Empty title="You have no bookings yet.">
          <Link to="/events" className="btn btn-primary">
            Browse events
          </Link>
        </Empty>
      ) : (
        <ul className="event-grid" aria-label="Bookings">
          {bookings.data.bookings.map((booking) => (
            <li key={booking.id}>
              <BookingRow
                booking={booking}
                onCancel={() => {
                  cancel.reset();
                  setCancelling(booking);
                }}
              />
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={cancelling !== null}
        title="Cancel this booking?"
        onClose={() => setCancelling(null)}
      >
        {cancelling && (
          <div className="stack">
            <p>
              {cancelling.tickets} {cancelling.tickets === 1 ? 'ticket' : 'tickets'} for{' '}
              {cancelling.event.name} will be released. This cannot be undone.
            </p>
            <FormError message={cancel.isError ? errorMessage(cancel.error) : null} />
            <div className="dialog-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCancelling(null)}
              >
                Keep booking
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={cancel.isPending}
                onClick={() => cancel.mutate(cancelling.id)}
              >
                {cancel.isPending ? 'Cancelling…' : 'Yes, cancel it'}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}
