import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { insertEvent } from '../helpers/events.js';
import { createAdminAndLogin, login, registerAndLogin } from '../helpers/users.js';

// The test clock stands at 2030-01-15T09:00:00Z.
const { app, prisma, clock } = createTestContext();
const at = (iso: string) => new Date(iso);
const bob = { name: 'Bob Iyer', email: 'bob@example.com', password: 'battery-staple' };

let asha: { id: string; token: string };
let eventId: string;

const book = (id: string, body: unknown, token = asha.token) =>
  request(app)
    .post(`/api/events/${id}/book`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const cancel = (id: string, token = asha.token) =>
  request(app).post(`/api/bookings/${id}/cancel`).set('Authorization', `Bearer ${token}`);

const mine = (token = asha.token) =>
  request(app).get('/api/bookings/me').set('Authorization', `Bearer ${token}`);

const seats = async (id = eventId) =>
  (await prisma.event.findUniqueOrThrow({ where: { id } })).seatsAvailable;

beforeEach(async () => {
  await resetDatabase(prisma);
  clock.set(new Date('2030-01-15T09:00:00.000Z'));
  asha = await registerAndLogin(app);
  // 50 seats at 499.99, starting 2030-03-01T10:00Z.
  eventId = (await insertEvent(prisma, { code: 'ROCK1', ticketPrice: '499.99' })).id;
});
afterAll(() => prisma.$disconnect());

describe('POST /api/events/:id/book', () => {
  it('stores the booking with user, tickets, prices, time and status, and takes the seats', async () => {
    const response = await book(eventId, { tickets: 3 });

    expect(response.status).toBe(201);
    expect(response.body.booking).toMatchObject({
      tickets: 3,
      unitPrice: '499.99',
      totalPrice: '1499.97',
      status: 'CONFIRMED',
      bookedAt: '2030-01-15T09:00:00.000Z',
      cancelledAt: null,
      event: { id: eventId, code: 'ROCK1', deleted: false },
    });
    const stored = await prisma.booking.findUniqueOrThrow({
      where: { id: response.body.booking.id },
    });
    expect(stored.userId).toBe(asha.id);
    expect(stored.totalPrice.toFixed(2)).toBe('1499.97');
    expect(await seats()).toBe(47);
  });

  it.each([
    ['0', { tickets: 0 }, 'must be at least 1'],
    ['-1', { tickets: -1 }, 'must be at least 1'],
    ['1.5', { tickets: 1.5 }, 'must be a whole number'],
    ['"2"', { tickets: '2' }, 'must be a number'],
    ['a missing field', {}, 'is required'],
    ['more than 10,000', { tickets: 10_001 }, 'must be at most 10,000'],
  ])('rejects %s with 400 and leaves the seats unchanged', async (_label, body, message) => {
    const response = await book(eventId, body);

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([{ field: 'tickets', message }]);
    expect(await seats()).toBe(50);
  });

  it('rejects more tickets than are available with 409 and leaves the seats unchanged', async () => {
    const response = await book(eventId, { tickets: 51 });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'INSUFFICIENT_SEATS',
      message: 'Only 50 seats are available.',
      details: [],
    });
    expect(await seats()).toBe(50);
  });

  it('books exactly the remaining seats, then refuses a sold-out event', async () => {
    expect((await book(eventId, { tickets: 50 })).status).toBe(201);
    expect(await seats()).toBe(0);

    const response = await book(eventId, { tickets: 1 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('SOLD_OUT');
  });

  it.each([
    ['has started', '2030-01-14T09:00:00Z'],
    ['starts exactly now', '2030-01-15T09:00:00Z'],
  ])('refuses an event that %s with 409', async (_label, startsAt) => {
    const started = await insertEvent(prisma, { code: 'LIVE1', startsAt: at(startsAt) });

    const response = await book(started.id, { tickets: 1 });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await seats(started.id)).toBe(50);
  });

  it.each([
    ['an unknown id', '7b0c6f3e-2f1a-4c55-9a51-6f1f1e0b9a10'],
    ['a malformed id', 'not-a-uuid'],
  ])('answers %s with 404', async (_label, id) => {
    const response = await book(id, { tickets: 1 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('answers a deleted event with 404', async () => {
    const deleted = await insertEvent(prisma, {
      code: 'GONE1',
      deletedAt: at('2030-01-10T00:00:00Z'),
    });

    expect((await book(deleted.id, { tickets: 1 })).status).toBe(404);
  });

  it('keeps the booked price when the event price changes later', async () => {
    const booked = await book(eventId, { tickets: 2 });
    await prisma.event.update({ where: { id: eventId }, data: { ticketPrice: '999.00' } });

    const [booking] = (await mine()).body.bookings;

    expect(booked.status).toBe(201);
    expect(booking).toMatchObject({ unitPrice: '499.99', totalPrice: '999.98' });
  });

  it('lets the same user book the same event twice', async () => {
    await book(eventId, { tickets: 1 });
    const second = await book(eventId, { tickets: 1 });

    expect(second.status).toBe(201);
    expect(await seats()).toBe(48);
  });

  it('requires a token', async () => {
    const response = await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 1 });

    expect(response.status).toBe(401);
  });
});

describe('GET /api/bookings/me', () => {
  it("returns only the caller's bookings, newest first, with event details", async () => {
    const other = await registerAndLogin(app, bob);
    await book(eventId, { tickets: 1 });
    clock.advanceSeconds(60);
    await book(eventId, { tickets: 2 });
    await book(eventId, { tickets: 5 }, other.token);

    const response = await mine();

    expect(response.status).toBe(200);
    const bookings = response.body.bookings as { tickets: number }[];
    expect(bookings.map((b) => b.tickets)).toEqual([2, 1]);
    expect(response.body.bookings[0].event).toEqual({
      id: eventId,
      code: 'ROCK1',
      name: 'Direct Insert',
      venue: 'Test Hall',
      category: 'OTHER',
      startsAt: '2030-03-01T10:00:00.000Z',
      deleted: false,
    });
  });

  it('returns an empty list for a user without bookings', async () => {
    expect((await mine()).body).toEqual({ bookings: [] });
  });

  it('requires a token', async () => {
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  let bookingId: string;
  beforeEach(async () => {
    bookingId = (await book(eventId, { tickets: 4 })).body.booking.id;
  });

  it('marks the booking cancelled and returns its seats', async () => {
    clock.advanceSeconds(30);

    const response = await cancel(bookingId);

    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      status: 'CANCELLED',
      cancelledAt: '2030-01-15T09:00:30.000Z',
    });
    expect(await seats()).toBe(50);
  });

  it('refuses a second cancel with 409 and returns the seats only once', async () => {
    await cancel(bookingId);

    const response = await cancel(bookingId);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
    expect(await seats()).toBe(50);
  });

  it.each([
    ['another user', () => registerAndLogin(app, bob)],
    ['an admin', () => createAdminAndLogin(app, prisma)],
  ])('refuses %s with 403', async (_label, login) => {
    const { token } = await login();

    const response = await cancel(bookingId, token);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('NOT_BOOKING_OWNER');
    expect(await seats()).toBe(46);
  });

  it.each([
    ['after the event has started', 3600 * 24 * 60],
    [
      'exactly at the start time',
      (Date.parse('2030-03-01T10:00:00Z') - Date.parse('2030-01-15T09:00:00Z')) / 1000,
    ],
  ])('refuses to cancel %s with 409', async (_label, seconds) => {
    clock.advanceSeconds(seconds);

    const response = await cancel(bookingId, await login(app));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('EVENT_STARTED');
    expect(await seats()).toBe(46);
  });

  it.each([
    ['an unknown id', '7b0c6f3e-2f1a-4c55-9a51-6f1f1e0b9a10'],
    ['a malformed id', 'not-a-uuid'],
  ])('answers %s with 404', async (_label, id) => {
    const response = await cancel(id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('BOOKING_NOT_FOUND');
  });
});

describe('deleting an event with bookings', () => {
  it('cancels the confirmed bookings of an upcoming event, in the same delete', async () => {
    const { token } = await createAdminAndLogin(app, prisma);
    const { id } = (await book(eventId, { tickets: 2 })).body.booking;

    expect(
      (await request(app).delete(`/api/events/${eventId}`).set('Authorization', `Bearer ${token}`))
        .status,
    ).toBe(204);

    const [booking] = (await mine()).body.bookings;
    expect(booking).toMatchObject({
      id,
      status: 'CANCELLED',
      cancelledAt: '2030-01-15T09:00:00.000Z',
      event: { deleted: true },
    });
  });

  it('keeps the bookings of an event that has already started', async () => {
    await book(eventId, { tickets: 2 });
    clock.set(new Date('2030-03-02T00:00:00Z'));
    const { token } = await createAdminAndLogin(app, prisma);

    await request(app).delete(`/api/events/${eventId}`).set('Authorization', `Bearer ${token}`);

    expect((await mine(await login(app))).body.bookings[0].status).toBe('CONFIRMED');
  });
});

describe('simultaneous requests', () => {
  it('20 requests for the last 5 seats give exactly 5 bookings and 0 seats', async () => {
    const small = await insertEvent(prisma, { code: 'TINY1', seatsAvailable: 5 });
    const users = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        registerAndLogin(app, {
          name: `Fan ${String(i)}`,
          email: `fan${String(i)}@example.com`,
          password: 'password-123',
        }),
      ),
    );

    const responses = await Promise.all(users.map((u) => book(small.id, { tickets: 1 }, u.token)));

    const statuses = responses.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 409)).toHaveLength(15);
    expect(await seats(small.id)).toBe(0);
    expect(await prisma.booking.count({ where: { eventId: small.id } })).toBe(5);
  });

  it('two simultaneous cancels return the seats once', async () => {
    const { id } = (await book(eventId, { tickets: 4 })).body.booking;

    const statuses = (await Promise.all([cancel(id), cancel(id)])).map((r) => r.status);

    expect(statuses.sort()).toEqual([200, 409]);
    expect(await seats()).toBe(50);
  });
});
