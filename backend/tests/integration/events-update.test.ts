import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { createEvent, eventInput, insertEvent } from '../helpers/events.js';
import { createAdminAndLogin, registerAndLogin } from '../helpers/users.js';

// The test clock stands at 2030-01-15T09:00:00Z.
const { app, prisma } = createTestContext();
const at = (iso: string) => new Date(iso);

let adminToken: string;
let userToken: string;
let eventId: string;

/** A full replacement body: every editable field, and no seats. */
const changes = (overrides: Record<string, unknown> = {}) => {
  const { seatsAvailable: _seats, ...fields } = eventInput({
    code: 'ROCK2',
    name: 'Rock Night II',
    venue: 'Stadium Pune',
    category: 'SPORTS',
    startsAt: '2030-03-01T20:00:00+05:30',
    ticketPrice: 1999,
  });
  return { ...fields, ...overrides };
};

const put = (id: string, body: object, token = adminToken) =>
  request(app).put(`/api/events/${id}`).set('Authorization', `Bearer ${token}`).send(body);

beforeEach(async () => {
  await resetDatabase(prisma);
  adminToken = (await createAdminAndLogin(app, prisma)).token;
  userToken = (await registerAndLogin(app)).token;
  eventId = (await createEvent(app, adminToken)).body.event.id;
});
afterAll(() => prisma.$disconnect());

describe('PUT /api/events/:id', () => {
  it('replaces every editable field and returns the event, seats untouched', async () => {
    const response = await put(eventId, changes({ code: ' rock2 ' }));

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: eventId,
      code: 'ROCK2',
      name: 'Rock Night II',
      venue: 'Stadium Pune',
      category: 'SPORTS',
      startsAt: '2030-03-01T14:30:00.000Z',
      ticketPrice: '1999.00',
      seatsAvailable: 200,
    });
    const stored = await prisma.event.findUnique({ where: { id: eventId } });
    expect(stored?.ticketPrice.toFixed(2)).toBe('1999.00');
    expect(stored?.seatsAvailable).toBe(200);
  });

  it('rejects a seats field: seats change only by booking, cancelling or adding seats', async () => {
    const response = await put(eventId, changes({ seatsAvailable: 999 }));

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({
      field: 'seatsAvailable',
      message: 'is not allowed',
    });
    expect((await prisma.event.findUnique({ where: { id: eventId } }))?.seatsAvailable).toBe(200);
  });

  it('requires every editable field, since PUT replaces them all', async () => {
    const { venue: _venue, ...withoutVenue } = changes();

    const response = await put(eventId, withoutVenue);

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({ field: 'venue', message: 'is required' });
  });

  it.each([
    ['a negative price', { ticketPrice: -5 }, 'ticketPrice'],
    ['an invalid code', { code: 'no spaces!' }, 'code'],
    ['a start time in the past', { startsAt: '2030-01-14T09:00:00Z' }, 'startsAt'],
    ['a start time of exactly now', { startsAt: '2030-01-15T09:00:00Z' }, 'startsAt'],
  ])('rejects %s with 400 and changes nothing', async (_label, overrides, field) => {
    const response = await put(eventId, changes(overrides));

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({ field, message: expect.any(String) });
    expect((await prisma.event.findUnique({ where: { id: eventId } }))?.code).toBe('ROCK1');
  });

  it.each([
    ['an unknown id', '7b0c6f3e-2f1a-4c55-9a51-6f1f1e0b9a10'],
    ['a malformed id', 'not-a-uuid'],
  ])('answers %s with 404', async (_label, id) => {
    const response = await put(id, changes());

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'EVENT_NOT_FOUND',
      message: 'Event not found.',
      details: [],
    });
  });

  it('answers a deleted event with 404', async () => {
    const deleted = await insertEvent(prisma, {
      code: 'GONE1',
      deletedAt: at('2030-01-10T00:00:00Z'),
    });

    const response = await put(deleted.id, changes());

    expect(response.status).toBe(404);
  });

  it.each([
    ['has started', '2030-01-14T09:00:00Z'],
    ['starts exactly now', '2030-01-15T09:00:00Z'],
  ])('refuses to edit an event that %s with 409', async (_label, startsAt) => {
    const started = await insertEvent(prisma, { code: 'LIVE1', startsAt: at(startsAt) });

    const response = await put(started.id, changes());

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'EVENT_STARTED',
      message: 'This event has already started.',
      details: [],
    });
    expect((await prisma.event.findUnique({ where: { id: started.id } }))?.name).toBe(
      'Direct Insert',
    );
  });

  it('lets an event keep its own code', async () => {
    const response = await put(eventId, changes({ code: 'rock1' }));

    expect(response.status).toBe(200);
    expect(response.body.event.code).toBe('ROCK1');
  });

  it.each([
    ['another upcoming event', {}],
    ['a deleted event, since codes stay reserved', { deletedAt: at('2030-01-10T00:00:00Z') }],
  ])('refuses a code held by %s with 409', async (_label, overrides) => {
    await insertEvent(prisma, { code: 'TAKEN1', ...overrides });

    const response = await put(eventId, changes({ code: 'taken1' }));

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual({
      code: 'CODE_TAKEN',
      message: 'An event with this code already exists.',
      details: [],
    });
    expect((await prisma.event.findUnique({ where: { id: eventId } }))?.code).toBe('ROCK1');
  });

  it('refuses a USER with 403', async () => {
    const response = await put(eventId, changes(), userToken);

    expect(response.status).toBe(403);
  });

  it('refuses a request without a token with 401', async () => {
    const response = await request(app).put(`/api/events/${eventId}`).send(changes());

    expect(response.status).toBe(401);
  });
});
