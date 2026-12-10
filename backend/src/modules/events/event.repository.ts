import type { Event, EventCategory, PrismaClient } from '../../generated/prisma/client.js';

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
  create(event: NewEvent): Promise<Event>;
}

export function createEventRepository(prisma: PrismaClient): EventRepository {
  return {
    create: (event) => prisma.event.create({ data: event }),
  };
}
