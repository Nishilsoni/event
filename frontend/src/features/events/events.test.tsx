import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { makeEvent, renderApp, signInAs, userAccount } from '../../test/render';

beforeEach(() => signInAs(userAccount));
afterEach(() => vi.useRealTimers());

describe('events page', () => {
  it('shows a loading state, then the events', async () => {
    server.use(http.get('/api/events', () => HttpResponse.json({ events: [makeEvent()] })));
    renderApp('/events');

    expect(screen.getByRole('status')).toHaveTextContent('Loading events');
    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByText('₹499.99')).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    server.use(http.get('/api/events', () => HttpResponse.json({ events: [] })));
    renderApp('/events');

    expect(await screen.findByText('No upcoming events yet.')).toBeInTheDocument();
  });

  it('shows an error state with a retry', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', details: [] } },
          { status: 500 },
        ),
      ),
    );
    renderApp('/events');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps the filters in the URL and clears them', async () => {
    const searched = vi.fn();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [] })),
      http.get('/api/events/search', ({ request }) => {
        searched(new URL(request.url).searchParams.toString());
        return HttpResponse.json({ events: [] });
      }),
    );
    const { router } = renderApp('/events');

    await userEvent.type(screen.getByLabelText('Name'), 'rock');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'CONCERT');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(router.state.location.search).toBe('?name=rock&category=CONCERT');
    expect(await screen.findByText('No events match these filters.')).toBeInTheDocument();
    expect(searched).toHaveBeenCalledWith('name=rock&category=CONCERT');

    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' })[0]!);

    expect(router.state.location.search).toBe('');
    expect(screen.getByLabelText('Name')).toHaveValue('');
  });

  it('reads filters from a shared URL', async () => {
    server.use(http.get('/api/events/search', () => HttpResponse.json({ events: [makeEvent()] })));
    renderApp('/events?venue=arena&maxPrice=500');

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByLabelText('Venue')).toHaveValue('arena');
    expect(screen.getByLabelText('Max price (₹)')).toHaveValue('500');
  });

  it('shows sold out and few seats in text, and disables booking when sold out', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({
          events: [
            makeEvent({ id: 'a', name: 'Gone Show', seatsAvailable: 0 }),
            makeEvent({ id: 'b', name: 'Nearly Gone', seatsAvailable: 3 }),
          ],
        }),
      ),
    );
    renderApp('/events');

    const gone = (await screen.findByRole('heading', { name: 'Gone Show' })).closest('article')!;
    expect(within(gone).getByRole('button', { name: 'Book Gone Show' })).toBeDisabled();
    expect(within(gone).getAllByText('Sold out').length).toBeGreaterThan(0);
    expect(screen.getByText('Few seats left: 3')).toBeInTheDocument();
  });

  it('disables booking once the start time passes while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const startsAt = new Date(Date.now() + 3_000).toISOString();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [makeEvent({ startsAt })] })),
    );
    renderApp('/events');
    const button = await screen.findByRole('button', { name: 'Book Rock Night' });
    expect(button).toBeEnabled();

    await act(() => vi.advanceTimersByTimeAsync(4_000));

    expect(screen.getByRole('button', { name: 'Book Rock Night' })).toBeDisabled();
  });
});

describe('book dialog', () => {
  it('limits the quantity to the seats available and shows a live total', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ events: [makeEvent({ seatsAvailable: 4 })] }),
      ),
    );
    renderApp('/events');
    await userEvent.click(await screen.findByRole('button', { name: 'Book Rock Night' }));
    const quantity = screen.getByLabelText('Tickets');

    expect(quantity).toHaveAttribute('max', '4');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '3');
    expect(screen.getByText('₹1,499.97')).toBeInTheDocument();

    await userEvent.clear(quantity);
    await userEvent.type(quantity, '5');
    expect(screen.getByText('Choose a whole number from 1 to 4.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeDisabled();
  });

  it('books and confirms', async () => {
    const event = makeEvent();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [event] })),
      http.post(`/api/events/${event.id}/book`, async ({ request }) => {
        const { tickets } = (await request.json()) as { tickets: number };
        return HttpResponse.json(
          {
            booking: {
              id: 'bk1',
              tickets,
              unitPrice: '499.99',
              totalPrice: '999.98',
              status: 'CONFIRMED',
              bookedAt: new Date().toISOString(),
              cancelledAt: null,
              event: { ...event, deleted: false },
            },
          },
          { status: 201 },
        );
      }),
    );
    renderApp('/events');
    await userEvent.click(await screen.findByRole('button', { name: 'Book Rock Night' }));
    await userEvent.clear(screen.getByLabelText('Tickets'));
    await userEvent.type(screen.getByLabelText('Tickets'), '2');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(await screen.findByRole('heading', { name: 'Booking confirmed' })).toBeInTheDocument();
    expect(screen.getByText(/2 tickets for Rock Night, ₹999.98 in total/)).toBeInTheDocument();
  });

  it('shows the server error when booking fails', async () => {
    const event = makeEvent();
    server.use(
      http.get('/api/events', () => HttpResponse.json({ events: [event] })),
      http.post(`/api/events/${event.id}/book`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'INSUFFICIENT_SEATS',
              message: 'Only 1 seat is available.',
              details: [],
            },
          },
          { status: 409 },
        ),
      ),
    );
    renderApp('/events');
    await userEvent.click(await screen.findByRole('button', { name: 'Book Rock Night' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat is available.');
  });
});
