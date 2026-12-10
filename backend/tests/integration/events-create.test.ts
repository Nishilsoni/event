import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { createEvent } from '../helpers/events.js';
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
