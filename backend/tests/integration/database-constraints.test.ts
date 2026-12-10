import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestPrisma, resetDatabase } from '../helpers/database.js';

const prisma = createTestPrisma();

const event = {
  code: 'CHECK1',
  name: 'Constraint Check',
  venue: 'Test Hall',
  category: 'OTHER' as const,
  startsAt: new Date('2030-06-01T18:00:00.000Z'),
  ticketPrice: '100.00',
  seatsAvailable: 10,
};

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

// These hold even if a bug or a manual query bypasses the application's own checks.
describe('database constraints on events', () => {
  it('reject negative seats', async () => {
    await expect(prisma.event.create({ data: { ...event, seatsAvailable: -1 } })).rejects.toThrow(
      /events_seats_available_non_negative/,
    );
  });

  it('reject a negative ticket price', async () => {
    await expect(prisma.event.create({ data: { ...event, ticketPrice: '-0.01' } })).rejects.toThrow(
      /events_ticket_price_non_negative/,
    );
  });

  it('allow zero seats and a free event', async () => {
    await expect(
      prisma.event.create({ data: { ...event, seatsAvailable: 0, ticketPrice: '0' } }),
    ).resolves.toMatchObject({ seatsAvailable: 0 });
  });
});
