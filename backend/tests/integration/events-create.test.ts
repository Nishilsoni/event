import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { createEvent, eventInput, insertEvent } from '../helpers/events.js';
import { createAdminAndLogin, registerAndLogin } from '../helpers/users.js';

const { app, prisma } = createTestContext();

let adminToken: string;
let userToken: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  adminToken = (await createAdminAndLogin(app, prisma)).token;
  userToken = (await registerAndLogin(app)).token;
});
afterAll(() => prisma.$disconnect());

describe('POST /api/events', () => {
  it('lets an admin create an event and returns it', async () => {
    const response = await createEvent(app, adminToken);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String),
        code: 'ROCK1',
        name: 'Rock Night',
        venue: 'Arena Mumbai',
        category: 'CONCERT',
        startsAt: '2030-02-14T14:00:00.000Z',
        ticketPrice: '1499.50',
        seatsAvailable: 200,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
  });

  it('stores the event with an exact decimal price, in UTC', async () => {
    const response = await createEvent(app, adminToken);
    expect(response.status).toBe(201);

    const stored = await prisma.event.findUnique({ where: { id: response.body.event.id } });
    expect(stored?.ticketPrice.toFixed(2)).toBe('1499.50');
    expect(stored?.startsAt.toISOString()).toBe('2030-02-14T14:00:00.000Z');
    expect(stored?.deletedAt).toBeNull();
  });

  it('refuses a USER with 403 and stores nothing', async () => {
    const response = await createEvent(app, userToken);

    expect(response.status).toBe(403);
    expect(await prisma.event.count()).toBe(0);
  });

  it('refuses a request without a token with 401', async () => {
    const response = await createEvent(app, '');

    expect(response.status).toBe(401);
  });
});

describe('POST /api/events validation', () => {
  const fields = [
    'code',
    'name',
    'venue',
    'category',
    'startsAt',
    'ticketPrice',
    'seatsAvailable',
  ] as const;

  const post = (body: object) =>
    request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(body);

  const expectRejected = async (body: object, field: string) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toContainEqual({ field, message: expect.any(String) });
    expect(await prisma.event.count()).toBe(0);
  };

  it.each(fields)('requires %s', async (field) => {
    const body = Object.fromEntries(Object.entries(eventInput()).filter(([key]) => key !== field));
    await expectRejected(body, field);
  });

  it('names every missing field at once', async () => {
    const response = await post({});

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      fields.map((field) => ({ field, message: 'is required' })),
    );
  });

  it.each([
    ['a numeric code', { code: 123 }, 'code'],
    ['a code with spaces', { code: 'ROCK 1' }, 'code'],
    ['a code with symbols', { code: 'rock!' }, 'code'],
    ['a code under 3 characters', { code: 'R1' }, 'code'],
    ['a code over 20 characters', { code: 'A'.repeat(21) }, 'code'],
    ['a blank name', { name: '   ' }, 'name'],
    ['a name over 200 characters', { name: 'n'.repeat(201) }, 'name'],
    ['a blank venue', { venue: '' }, 'venue'],
    ['an unknown category', { category: 'PARTY' }, 'category'],
    ['a lower-case category', { category: 'concert' }, 'category'],
    ['a start time that is not a date', { startsAt: 'next friday' }, 'startsAt'],
    ['a start time without a time zone', { startsAt: '2030-02-14T19:30:00' }, 'startsAt'],
    ['a start time as a number', { startsAt: 1896000000000 }, 'startsAt'],
    ['a price sent as a string', { ticketPrice: '1499.50' }, 'ticketPrice'],
    ['seats sent as a string', { seatsAvailable: '200' }, 'seatsAvailable'],
    ['an unknown field', { deletedAt: null }, 'deletedAt'],
  ])('rejects %s', (_label, overrides, field) => expectRejected(eventInput(overrides), field));

  it('trims text fields and upper-cases the code', async () => {
    const response = await post(
      eventInput({ code: '  rock-1_b ', name: '  Rock Night ', venue: ' Arena  ' }),
    );

    expect(response.status).toBe(201);
    expect(response.body.event).toMatchObject({
      code: 'ROCK-1_B',
      name: 'Rock Night',
      venue: 'Arena',
    });
  });
});

describe('POST /api/events business rules', () => {
  // The test clock stands at 2030-01-15T09:00:00Z.
  const post = (overrides: Record<string, unknown>) => createEvent(app, adminToken, overrides);

  it.each([
    ['a start time in the past', { startsAt: '2030-01-14T09:00:00Z' }, 'startsAt'],
    ['a start time of exactly now', { startsAt: '2030-01-15T09:00:00Z' }, 'startsAt'],
    ['a negative price', { ticketPrice: -1 }, 'ticketPrice'],
    ['a price with three decimals', { ticketPrice: 10.555 }, 'ticketPrice'],
    ['a price above 99,999,999.99', { ticketPrice: 100_000_000 }, 'ticketPrice'],
    ['negative seats', { seatsAvailable: -1 }, 'seatsAvailable'],
    ['fractional seats', { seatsAvailable: 10.5 }, 'seatsAvailable'],
    ['more than 1,000,000 seats', { seatsAvailable: 1_000_001 }, 'seatsAvailable'],
  ])('rejects %s with 400', async (_label, overrides, field) => {
    const response = await post(overrides);

    expect(response.status).toBe(400);
    expect(response.body.error.details).toContainEqual({ field, message: expect.any(String) });
    expect(await prisma.event.count()).toBe(0);
  });

  it('says a past start time must be in the future', async () => {
    const response = await post({ startsAt: '2030-01-14T09:00:00Z' });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'startsAt', message: 'must be in the future' },
    ]);
  });

  it.each([
    ['a start one second from now', { startsAt: '2030-01-15T09:00:01Z' }],
    ['a free event', { ticketPrice: 0 }],
    ['the largest price', { ticketPrice: 99_999_999.99 }],
    ['a price with one decimal', { ticketPrice: 0.5 }],
    ['no seats yet', { seatsAvailable: 0 }],
    ['1,000,000 seats', { seatsAvailable: 1_000_000 }],
  ])('accepts %s', async (_label, overrides) => {
    const response = await post(overrides);

    expect(response.status).toBe(201);
  });

  it('keeps the price exact', async () => {
    const response = await post({ ticketPrice: 99_999_999.99 });

    expect(response.body.event.ticketPrice).toBe('99999999.99');
  });
});

describe('POST /api/events with a code already in use', () => {
  const codeTaken = {
    code: 'CODE_TAKEN',
    message: 'An event with this code already exists.',
    details: [],
  };

  it.each(['ROCK1', 'rock1', '  Rock1 '])('rejects %j with 409 when ROCK1 exists', async (code) => {
    await createEvent(app, adminToken, { code: 'ROCK1' });

    const response = await createEvent(app, adminToken, { code, name: 'Another Show' });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual(codeTaken);
    expect(await prisma.event.count()).toBe(1);
  });

  it('keeps the code of a deleted event reserved', async () => {
    await insertEvent(prisma, { code: 'ROCK1', deletedAt: new Date('2030-01-10T00:00:00Z') });

    const response = await createEvent(app, adminToken, { code: 'ROCK1' });

    expect(response.status).toBe(409);
    expect(response.body.error).toEqual(codeTaken);
  });

  it('lets exactly one of two simultaneous creates with the same code succeed', async () => {
    const responses = await Promise.all([
      createEvent(app, adminToken, { code: 'ROCK1' }),
      createEvent(app, adminToken, { code: 'rock1' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.event.count()).toBe(1);
  });
});
