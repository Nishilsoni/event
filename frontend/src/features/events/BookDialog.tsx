import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../api/client';
import { eventsApi } from '../../api/endpoints';
import type { Booking, Event } from '../../api/types';
import { Dialog } from '../../components/Dialog';
import { FormError } from '../../components/States';
import { formatInr, multiplyAmount } from '../../lib/money';
import { formatDateTime } from '../../lib/time';
import { useHasStarted } from '../../lib/useHasStarted';
import { useToken } from '../auth/AuthContext';

/** The server's per-booking limit. */
const MAX_TICKETS = 10_000;

export function BookDialog({ event, onClose }: { event: Event; onClose: () => void }) {
  const token = useToken();
  const queryClient = useQueryClient();
  const started = useHasStarted(event.startsAt);
  const max = Math.min(event.seatsAvailable, MAX_TICKETS);
  const [quantity, setQuantity] = useState('1');
  const [booked, setBooked] = useState<Booking | null>(null);

  const tickets = Number(quantity);
  const valid = Number.isInteger(tickets) && tickets >= 1 && tickets <= max;

  const book = useMutation({
    mutationFn: () => eventsApi.book(token, event.id, tickets),
    onSuccess: ({ booking }) => setBooked(booking),
    onSettled: () => {
      // Seats changed either way (booked, or someone else got there first).
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });

  return (
    <Dialog open title={booked ? 'Booking confirmed' : `Book ${event.name}`} onClose={onClose}>
      {booked ? (
        <div className="stack">
          <p>
            {booked.tickets} {booked.tickets === 1 ? 'ticket' : 'tickets'} for {event.name},{' '}
            {formatInr(booked.totalPrice)} in total.
          </p>
          <div className="dialog-actions">
            <Link to="/bookings" className="btn btn-secondary">
              View my bookings
            </Link>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form
          className="stack"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (valid && !started) book.mutate();
          }}
        >
          <p className="muted">
            {event.venue} · <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
          </p>
          <div className="field">
            <label htmlFor="tickets" className="field-label">
              Tickets
            </label>
            <input
              id="tickets"
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              step={1}
              value={quantity}
              aria-describedby="tickets-hint"
              aria-invalid={valid ? undefined : true}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <p id="tickets-hint" className="field-hint">
              From 1 to {max}. {formatInr(event.ticketPrice)} each.
            </p>
          </div>
          <p className="total" aria-live="polite">
            Total:{' '}
            <strong>{valid ? formatInr(multiplyAmount(event.ticketPrice, tickets)) : '—'}</strong>
          </p>
          {!valid && quantity !== '' && (
            <p className="field-error">Choose a whole number from 1 to {max}.</p>
          )}
          {started && (
            <p className="field-error">This event has started, so it can no longer be booked.</p>
          )}
          <FormError message={book.isError ? errorMessage(book.error) : null} />
          <div className="dialog-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!valid || started || book.isPending}
            >
              {book.isPending ? 'Booking…' : 'Confirm booking'}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
