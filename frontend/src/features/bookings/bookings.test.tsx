import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Booking } from '../../api/types';
import { server } from '../../test/server';
import { renderApp, signInAs, userAccount } from '../../test/render';

const future = () => new Date(Date.now() + 86_400_000).toISOString();
const booking = (
  overrides: Partial<Booking> & { name: string; startsAt?: string; deleted?: boolean },
): Booking => {
  const { name, startsAt = future(), deleted = false, ...rest } = overrides;
  return {
    id: name,
    tickets: 2,
    unitPrice: '100.00',
    totalPrice: '200.00',
    status: 'CONFIRMED',
    bookedAt: '2030-01-01T00:00:00.000Z',
    cancelledAt: null,
    event: {
      id: `e-${name}`,
      code: 'X1',
      name,
      venue: 'Hall',
      category: 'OTHER',
      startsAt,
      deleted,
    },
    ...rest,
  };
};

beforeEach(() => signInAs(userAccount));

describe('my bookings', () => {
  it('offers cancel only where cancellation is possible', async () => {
    server.use(
      http.get('/api/bookings/me', () =>
        HttpResponse.json({
          bookings: [
            booking({ name: 'Upcoming' }),
            booking({ name: 'Past', startsAt: '2020-01-01T00:00:00.000Z' }),
            booking({
              name: 'Cancelled',
              status: 'CANCELLED',
              cancelledAt: '2030-01-02T00:00:00.000Z',
            }),
          ],
        }),
      ),
    );
    renderApp('/bookings');

    const card = async (name: string) =>
      (await screen.findByRole('heading', { name })).closest('article')!;
    expect(
      within(await card('Upcoming')).getByRole('button', { name: 'Cancel booking' }),
    ).toBeInTheDocument();
    expect(
      within(await card('Past')).queryByRole('button', { name: 'Cancel booking' }),
    ).not.toBeInTheDocument();
    expect(
      within(await card('Cancelled')).queryByRole('button', { name: 'Cancel booking' }),
    ).not.toBeInTheDocument();
  });

  it('asks for confirmation, then cancels', async () => {
    let cancelled = false;
    server.use(
      http.get('/api/bookings/me', () =>
        HttpResponse.json({
          bookings: [
            cancelled
              ? booking({ name: 'Upcoming', status: 'CANCELLED', cancelledAt: future() })
              : booking({ name: 'Upcoming' }),
          ],
        }),
      ),
      http.post('/api/bookings/Upcoming/cancel', () => {
        cancelled = true;
        return HttpResponse.json({ booking: booking({ name: 'Upcoming', status: 'CANCELLED' }) });
      }),
    );
    renderApp('/bookings');

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel booking' }));
    expect(screen.getByRole('heading', { name: 'Cancel this booking?' })).toBeInTheDocument();
    expect(cancelled).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel it' }));

    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(cancelled).toBe(true);
  });

  it('shows an empty state', async () => {
    server.use(http.get('/api/bookings/me', () => HttpResponse.json({ bookings: [] })));
    renderApp('/bookings');

    expect(await screen.findByText('You have no bookings yet.')).toBeInTheDocument();
  });
});
