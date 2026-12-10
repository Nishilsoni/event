import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { insertEvent } from '../helpers/events.js';
import { registerAndLogin } from '../helpers/users.js';

// The test clock stands at 2030-01-15T09:00:00Z.
const { app, prisma } = createTestContext();
const at = (iso: string) => new Date(iso);

let userToken: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  userToken = (await registerAndLogin(app)).token;
});
afterAll(() => prisma.$disconnect());

const list = (token = userToken) =>
  request(app).get('/api/events').set('Authorization', `Bearer ${token}`);
/** The listed event codes, in order; fails the test unless the list call succeeded. */
const listedCodes = async () => {
  const response = await list();
  expect(response.status).toBe(200);
  return (response.body.events as { code: string }[]).map((event) => event.code);
};

describe('GET /api/events', () => {
  it('lists upcoming events, soonest first', async () => {
    await insertEvent(prisma, { code: 'MARCH', startsAt: at('2030-03-01T10:00:00Z') });
    await insertEvent(prisma, { code: 'JAN', startsAt: at('2030-01-20T10:00:00Z') });
    await insertEvent(prisma, { code: 'FEB', startsAt: at('2030-02-01T10:00:00Z') });

    expect(await listedCodes()).toEqual(['JAN', 'FEB', 'MARCH']);
  });

  it('leaves out events that have started, including one starting exactly now', async () => {
    await insertEvent(prisma, { code: 'PAST', startsAt: at('2030-01-14T09:00:00Z') });
    await insertEvent(prisma, { code: 'NOW', startsAt: at('2030-01-15T09:00:00Z') });
    await insertEvent(prisma, { code: 'NEXT', startsAt: at('2030-01-15T09:00:01Z') });

    expect(await listedCodes()).toEqual(['NEXT']);
  });

  it('leaves out deleted events', async () => {
    await insertEvent(prisma, { code: 'GONE', deletedAt: at('2030-01-10T00:00:00Z') });
    await insertEvent(prisma, { code: 'KEPT' });

    expect(await listedCodes()).toEqual(['KEPT']);
  });

  it('keeps sold-out events, so they can be shown as sold out', async () => {
    await insertEvent(prisma, { code: 'SOLDOUT', seatsAvailable: 0 });

    expect(await listedCodes()).toEqual(['SOLDOUT']);
  });

  it('orders events starting at the same time by code', async () => {
    await insertEvent(prisma, { code: 'BBB', startsAt: at('2030-02-01T10:00:00Z') });
    await insertEvent(prisma, { code: 'AAA', startsAt: at('2030-02-01T10:00:00Z') });

    expect(await listedCodes()).toEqual(['AAA', 'BBB']);
  });

  it('shows each event with an exact price and UTC times', async () => {
    const event = await insertEvent(prisma, { ticketPrice: '750.5' });

    const response = await list();

    expect(response.body).toEqual({
      events: [
        {
          id: event.id,
          code: 'DIRECT1',
          name: 'Direct Insert',
          venue: 'Test Hall',
          category: 'OTHER',
          startsAt: '2030-03-01T10:00:00.000Z',
          ticketPrice: '750.50',
          seatsAvailable: 50,
          createdAt: event.createdAt.toISOString(),
          updatedAt: event.updatedAt.toISOString(),
        },
      ],
    });
  });

  it('returns an empty list when nothing is upcoming', async () => {
    const response = await list();

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/events');

    expect(response.status).toBe(401);
  });
});
