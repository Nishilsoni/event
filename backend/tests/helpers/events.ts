import type { Express } from 'express';
import request from 'supertest';
import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js';

/** A valid create-event body. The test clock stands at 2030-01-15T09:00Z, so 14 Feb 2030 is upcoming. */
export const eventInput = (overrides: Record<string, unknown> = {}) => ({
  code: 'ROCK1',
  name: 'Rock Night',
  venue: 'Arena Mumbai',
  category: 'CONCERT',
  startsAt: '2030-02-14T19:30:00+05:30',
  ticketPrice: 1499.5,
  seatsAvailable: 200,
  ...overrides,
});

export function createEvent(app: Express, token: string, overrides: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${token}`)
    .send(eventInput(overrides));
}

/** Inserts straight into the database, for set-ups the API refuses (past or deleted events). */
export function insertEvent(
  prisma: PrismaClient,
  overrides: Partial<Prisma.EventCreateInput> = {},
) {
  return prisma.event.create({
    data: {
      code: 'DIRECT1',
      name: 'Direct Insert',
      venue: 'Test Hall',
      category: 'OTHER',
      startsAt: new Date('2030-03-01T10:00:00.000Z'),
      ticketPrice: '500.00',
      seatsAvailable: 50,
      ...overrides,
    },
  });
}
