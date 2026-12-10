import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { eventsApi } from '../../api/endpoints';
import type { Event, EventInput } from '../../api/types';
import { Dialog } from '../../components/Dialog';
import { Empty, ErrorState, FormError, Loading } from '../../components/States';
import { formatInr } from '../../lib/money';
import { formatDateTime } from '../../lib/time';
import { useToken } from '../auth/AuthContext';
import { SeatBadge } from '../events/EventCard';
import { EventForm } from './EventForm';

type Panel =
  | { kind: 'create' }
  | { kind: 'edit'; event: Event }
  | { kind: 'delete'; event: Event }
  | { kind: 'seats'; event: Event }
  | null;

export function AdminPage() {
  const token = useToken();
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<Panel>(null);
  const [seats, setSeats] = useState('10');

  const events = useQuery({ queryKey: ['events', {}], queryFn: () => eventsApi.list(token) });

  const done = () => {
    setPanel(null);
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['bookings'] });
  };
  const create = useMutation({
    mutationFn: (body: EventInput) => eventsApi.create(token, body),
    onSuccess: done,
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: EventInput }) => {
      const { seatsAvailable: _seats, ...fields } = body;
      return eventsApi.update(token, id, fields);
    },
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: (id: string) => eventsApi.remove(token, id),
    onSuccess: done,
  });
  const addSeats = useMutation({
    mutationFn: ({ id, count }: { id: string; count: number }) =>
      eventsApi.addSeats(token, id, count),
    onSuccess: done,
  });

  const open = (next: Panel) => {
    create.reset();
    update.reset();
    remove.reset();
    addSeats.reset();
    setSeats('10');
    setPanel(next);
  };
  const seatCount = Number(seats);
  const seatsValid = Number.isInteger(seatCount) && seatCount >= 1 && seatCount <= 1_000_000;

  return (
    <section aria-labelledby="admin-title">
      <div className="page-head">
        <h1 id="admin-title" className="page-title">
          Manage events
        </h1>
        <button type="button" className="btn btn-primary" onClick={() => open({ kind: 'create' })}>
          Add event
        </button>
      </div>

      {events.isPending ? (
        <Loading label="Loading events…" />
      ) : events.isError ? (
        <ErrorState message={errorMessage(events.error)} onRetry={() => void events.refetch()} />
      ) : events.data.events.length === 0 ? (
        <Empty title="No upcoming events. Add the first one." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Upcoming events</caption>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Starts</th>
                <th scope="col">Price</th>
                <th scope="col">Seats</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {events.data.events.map((event) => (
                <tr key={event.id}>
                  <td>
                    <span className="code">{event.code}</span>
                    <br />
                    <strong>{event.name}</strong>
                    <br />
                    <span className="muted small">{event.venue}</span>
                  </td>
                  <td data-label="Starts">{formatDateTime(event.startsAt)}</td>
                  <td data-label="Price">{formatInr(event.ticketPrice)}</td>
                  <td data-label="Seats">
                    <SeatBadge seats={event.seatsAvailable} />
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-small btn-secondary"
                        onClick={() => open({ kind: 'edit', event })}
                        aria-label={`Edit ${event.name}`}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-secondary"
                        onClick={() => open({ kind: 'seats', event })}
                        aria-label={`Add seats to ${event.name}`}
                      >
                        Add seats
                      </button>
                      <button
                        type="button"
                        className="btn btn-small btn-danger"
                        onClick={() => open({ kind: 'delete', event })}
                        aria-label={`Delete ${event.name}`}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={panel?.kind === 'create'} title="Add event" onClose={() => setPanel(null)}>
        <EventForm
          pending={create.isPending}
          error={create.error}
          submitLabel="Create event"
          onSubmit={(body) => create.mutate(body)}
          onCancel={() => setPanel(null)}
        />
      </Dialog>

      <Dialog open={panel?.kind === 'edit'} title="Edit event" onClose={() => setPanel(null)}>
        {panel?.kind === 'edit' && (
          <EventForm
            event={panel.event}
            pending={update.isPending}
            error={update.error}
            submitLabel="Save changes"
            onSubmit={(body) => update.mutate({ id: panel.event.id, body })}
            onCancel={() => setPanel(null)}
          />
        )}
      </Dialog>

      <Dialog
        open={panel?.kind === 'delete'}
        title="Delete this event?"
        onClose={() => setPanel(null)}
      >
        {panel?.kind === 'delete' && (
          <div className="stack">
            <p>
              <strong>{panel.event.name}</strong> will be removed from the listings.{' '}
              <strong>All confirmed bookings for it will be cancelled.</strong> Its code{' '}
              <span className="code">{panel.event.code}</span> cannot be reused.
            </p>
            <FormError message={remove.isError ? errorMessage(remove.error) : null} />
            <div className="dialog-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setPanel(null)}>
                Keep event
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate(panel.event.id)}
              >
                {remove.isPending ? 'Deleting…' : 'Delete and cancel bookings'}
              </button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={panel?.kind === 'seats'} title="Add seats" onClose={() => setPanel(null)}>
        {panel?.kind === 'seats' && (
          <form
            className="stack"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (seatsValid) addSeats.mutate({ id: panel.event.id, count: seatCount });
            }}
          >
            <p>
              {panel.event.name} has {panel.event.seatsAvailable} seats available.
            </p>
            <div className="field">
              <label htmlFor="seats" className="field-label">
                Seats to add
              </label>
              <input
                id="seats"
                className="input"
                type="number"
                min={1}
                step={1}
                value={seats}
                aria-invalid={seatsValid ? undefined : true}
                onChange={(e) => setSeats(e.target.value)}
              />
              {!seatsValid && (
                <p className="field-error">Use a whole number from 1 to 1,000,000.</p>
              )}
            </div>
            <FormError message={addSeats.isError ? errorMessage(addSeats.error) : null} />
            <div className="dialog-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setPanel(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!seatsValid || addSeats.isPending}
              >
                {addSeats.isPending ? 'Adding…' : 'Add seats'}
              </button>
            </div>
          </form>
        )}
      </Dialog>
    </section>
  );
}
