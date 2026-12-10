import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { adminAccount, makeEvent, renderApp, signInAs } from '../../test/render';

beforeEach(() => signInAs(adminAccount));

describe('admin page', () => {
  it('creates an event with the API body format', async () => {
    const created = vi.fn();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [] })),
      http.post('/api/events', async ({ request }) => {
        created(await request.json());
        return HttpResponse.json({ event: makeEvent() }, { status: 201 });
      }),
    );
    renderApp('/admin');

    await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
    await userEvent.type(screen.getByLabelText('Code'), 'rock1');
    await userEvent.type(screen.getByLabelText('Name'), 'Rock Night');
    await userEvent.type(screen.getByLabelText('Venue'), 'Arena Mumbai');
    await userEvent.type(screen.getByLabelText('Starts at'), '2099-02-14T19:30');
    await userEvent.type(screen.getByLabelText('Ticket price (₹)'), '1499.50');
    await userEvent.clear(screen.getByLabelText('Seats'));
    await userEvent.type(screen.getByLabelText('Seats'), '200');
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    await vi.waitFor(() => expect(created).toHaveBeenCalled());
    expect(created).toHaveBeenCalledWith({
      code: 'rock1',
      name: 'Rock Night',
      venue: 'Arena Mumbai',
      category: 'CONCERT',
      startsAt: new Date('2099-02-14T19:30').toISOString(),
      ticketPrice: 1499.5,
      seatsAvailable: 200,
    });
  });

  it('shows server field errors on the form', async () => {
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [] })),
      http.post('/api/events', () =>
        HttpResponse.json(
          {
            error: {
              code: 'CODE_TAKEN',
              message: 'An event with this code already exists.',
              details: [],
            },
          },
          { status: 409 },
        ),
      ),
    );
    renderApp('/admin');
    await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
    await userEvent.type(screen.getByLabelText('Code'), 'rock1');
    await userEvent.type(screen.getByLabelText('Name'), 'Rock Night');
    await userEvent.type(screen.getByLabelText('Venue'), 'Arena');
    await userEvent.type(screen.getByLabelText('Starts at'), '2099-02-14T19:30');
    await userEvent.type(screen.getByLabelText('Ticket price (₹)'), '10');
    await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An event with this code already exists.',
    );
  });

  it('warns that deleting cancels bookings before deleting', async () => {
    const event = makeEvent();
    const deleted = vi.fn();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [event] })),
      http.delete(`/api/events/${event.id}`, () => {
        deleted();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderApp('/admin');

    await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
    expect(
      screen.getByText('All confirmed bookings for it will be cancelled.'),
    ).toBeInTheDocument();
    expect(deleted).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete and cancel bookings' }));

    await vi.waitFor(() => expect(deleted).toHaveBeenCalledOnce());
  });

  it('adds seats', async () => {
    const event = makeEvent();
    const added = vi.fn();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [event] })),
      http.post(`/api/events/${event.id}/add-seats`, async ({ request }) => {
        added(await request.json());
        return HttpResponse.json({ event: { ...event, seatsAvailable: 75 } });
      }),
    );
    renderApp('/admin');

    await userEvent.click(await screen.findByRole('button', { name: 'Add seats to Rock Night' }));
    await userEvent.clear(screen.getByLabelText('Seats to add'));
    await userEvent.type(screen.getByLabelText('Seats to add'), '25');
    await userEvent.click(screen.getByRole('button', { name: 'Add seats' }));

    await vi.waitFor(() => expect(added).toHaveBeenCalledWith({ seats: 25 }));
  });
});
