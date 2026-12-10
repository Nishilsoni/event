import type { Event, EventCategory, PrismaClient } from '../../generated/prisma/client.js';
import { ConflictError } from '../../shared/errors.js';
import { isUniqueViolation } from '../../shared/prisma.js';

export interface NewEvent {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  /** Decimal string, e.g. "1499.50"; never a float. */
  ticketPrice: string;
  seatsAvailable: number;
}

export interface EventRepository {
  /** Throws ConflictError CODE_TAKEN if any event, deleted or not, has this code. */
  create(event: NewEvent): Promise<Event>;
  /** Events starting after `now` that are not deleted, soonest first, ties by code. */
  findUpcoming(now: Date): Promise<Event[]>;
}

export function createEventRepository(prisma: PrismaClient): EventRepository {
  return {
    create: (event) => withUniqueCode(prisma.event.create({ data: event })),

    findUpcoming: (now) =>
      prisma.event.findMany({
        where: { deletedAt: null, startsAt: { gt: now } },
        orderBy: [{ startsAt: 'asc' }, { code: 'asc' }],
      }),
  };
}

/** The unique index on code decides, so two simultaneous writes cannot both claim a code. */
async function withUniqueCode<T>(write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('CODE_TAKEN', 'An event with this code already exists.');
    }
    throw error;
  }
}
