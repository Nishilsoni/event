import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { createEvent, insertEvent } from '../helpers/events.js';
import { createAdminAndLogin, registerAndLogin } from '../helpers/users.js';

// The test clock stands at 2030-01-15T09:00:00Z.
const { app, prisma } = createTestContext();
const at = (iso: string) => new Date(iso);

let adminToken: string;
let userToken: string;
let eventId: string;

const addSeats = (id: string, body: unknown, token = adminToken) =>
  request(app)
    .post(`/api/events/${id}/add-seats`)
    .set('Authorization', `Bearer ${token}`)
    .send(body as object);

const storedSeats = async (id: string) =>
  (await prisma.event.findUnique({ where: { id } }))?.seatsAvailable;

beforeEach(async () => {
  await resetDatabase(prisma);
  adminToken = (await createAdminAndLogin(app, prisma)).token;
  userToken = (await registerAndLogin(app)).token;
  eventId = (await createEvent(app, adminToken)).body.event.id; // 200 seats
});
afterAll(() => prisma.$disconnect());

describe('POST /api/events/:id/add-seats', () => {
  it('adds to the available seats and returns the event', async () => {
    const response = await addSeats(eventId, { seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: eventId,
      code: 'ROCK1',
      ticketPrice: '1499.50',
      seatsAvailable: 250,
    });
    expect(await storedSeats(eventId)).toBe(250);
  });

  it('reopens a sold-out event', async () => {
    const soldOut = await insertEvent(prisma, { seatsAvailable: 0 });

    const response = await addSeats(soldOut.id, { seats: 1 });

    expect(response.status).toBe(200);
    expect(response.body.event.seatsAvailable).toBe(1);
  });

  it.each([
    ['zero', { seats: 0 }, 'must be at least 1'],
    ['a negative number', { seats: -5 }, 'must be at least 1'],
    ['a fractional number', { seats: 1.5 }, 'must be a whole number'],
    ['a numeric string', { seats: '10' }, 'must be a number'],
    ['null', { seats: null }, 'must be a number'],
    ['a missing field', {}, 'is required'],
    ['more than 1,000,000 at once', { seats: 1_000_001 }, 'must be at most 1,000,000'],
  ])('rejects %s with 400 and leaves the seats unchanged', async (_label, body, message) => {
    const response = await addSeats(eventId, body);

    expect(response.status).toBe(400);
    expect(response.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'The request is invalid.',
      details: [{ field: 'seats', message }],
    });
    expect(await storedSeats(eventId)).toBe(200);
  });

  it('rejects unknown fields with 400', async () => {
    const response = await addSeats(eventId, { seats: 5, seatsAvailable: 1000 });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'seatsAvailable', message: 'is not allowed' },
    ]);
    expect(await storedSeats(eventId)).toBe(200);
  });

  it('allows reaching exactly 1,000,000 seats', async () => {
    const big = await insertEvent(prisma, { seatsAvailable: 999_990 });

    const response = await addSeats(big.id, { seats: 10 });

    expect(response.status).toBe(200);
    expect(response.body.event.seatsAvailable).toBe(1_000_000);
  });

  it('refuses to go past 1,000,000 seats with 409', async () => {
    const big = await insertEvent(prisma, { seatsAvailable: 999_990 });

    const response = await addSeats(big.id, { seats: 11 });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'SEAT_LIMIT_EXCEEDED',
      message: 'An event can have at most 1,000,000 seats available.',
      details: [],
    });
    expect(await storedSeats(big.id)).toBe(999_990);
  });

  it.each([
    ['has started', '2030-01-14T09:00:00Z'],
    ['starts exactly now', '2030-01-15T09:00:00Z'],
  ])('refuses an event that %s with 409', async (_label, startsAt) => {
    const started = await insertEvent(prisma, { code: 'LIVE1', startsAt: at(startsAt) });

    const response = await addSeats(started.id, { seats: 5 });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'EVENT_STARTED',
      message: 'This event has already started.',
      details: [],
    });
    expect(await storedSeats(started.id)).toBe(50);
  });

  it.each([
    ['an unknown id', '7b0c6f3e-2f1a-4c55-9a51-6f1f1e0b9a10'],
    ['a malformed id', 'not-a-uuid'],
  ])('answers %s with 404', async (_label, id) => {
    const response = await addSeats(id, { seats: 5 });

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'EVENT_NOT_FOUND',
      message: 'Event not found.',
      details: [],
    });
  });

  it('answers a deleted event with 404 and leaves its seats alone', async () => {
    const deleted = await insertEvent(prisma, {
      code: 'GONE1',
      deletedAt: at('2030-01-10T00:00:00Z'),
    });

    const response = await addSeats(deleted.id, { seats: 5 });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
    expect(await storedSeats(deleted.id)).toBe(50);
  });

  it('applies every one of several simultaneous additions', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => addSeats(eventId, { seats: 5 })),
    );

    expect(responses.map((r) => r.status)).toEqual(Array(10).fill(200));
    expect(await storedSeats(eventId)).toBe(250);
  });

  it('refuses a USER with 403', async () => {
    const response = await addSeats(eventId, { seats: 5 }, userToken);

    expect(response.status).toBe(403);
    expect(await storedSeats(eventId)).toBe(200);
  });

  it('refuses a request without a token with 401', async () => {
    const response = await request(app).post(`/api/events/${eventId}/add-seats`).send({ seats: 5 });

    expect(response.status).toBe(401);
  });
});
