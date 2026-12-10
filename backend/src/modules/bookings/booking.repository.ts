import {
  Prisma,
  type Booking,
  type Event,
  type PrismaClient,
} from '../../generated/prisma/client.js';

export type BookingWithEvent = Booking & { event: Event };

export type CancelOutcome = 'cancelled' | 'not-confirmed' | 'event-started';

export interface BookingRepository {
  /**
   * In one transaction: takes `tickets` seats from the event only if it is not deleted, starts
   * after `now` and has enough seats, then records the booking at the event's current price.
   * Returns null when the event did not qualify; nothing is written then.
   */
  book(input: {
    userId: string;
    eventId: string;
    tickets: number;
    now: Date;
  }): Promise<BookingWithEvent | null>;
  findById(id: string): Promise<BookingWithEvent | null>;
  /** The user's bookings, newest first, with their events (deleted ones included). */
  findByUser(userId: string): Promise<BookingWithEvent[]>;
  /**
   * In one transaction: marks the booking cancelled only if it is still CONFIRMED, then returns
   * its seats only if the event has not started. Either failure rolls the whole thing back.
   */
  cancel(id: string, now: Date): Promise<CancelOutcome>;
}

/** Interactive transactions may wait for a pooled connection when many requests arrive at once. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 10_000 };

class Rollback extends Error {
  constructor(readonly outcome: CancelOutcome) {
    super(outcome);
  }
}

export function createBookingRepository(prisma: PrismaClient): BookingRepository {
  return {
    book: ({ userId, eventId, tickets, now }) =>
      prisma.$transaction(async (tx) => {
        // The condition and the decrement are one statement, so two requests cannot both take the last seats.
        const [event] = await tx.event.updateManyAndReturn({
          where: {
            id: eventId,
            deletedAt: null,
            startsAt: { gt: now },
            seatsAvailable: { gte: tickets },
          },
          data: { seatsAvailable: { decrement: tickets } },
        });
        if (!event) return null;
        return tx.booking.create({
          data: {
            userId,
            eventId,
            tickets,
            unitPrice: event.ticketPrice,
            totalPrice: new Prisma.Decimal(event.ticketPrice).mul(tickets),
            bookedAt: now,
          },
          include: { event: true },
        });
      }, TX_OPTIONS),

    findById: (id) => prisma.booking.findUnique({ where: { id }, include: { event: true } }),

    findByUser: (userId) =>
      prisma.booking.findMany({
        where: { userId },
        include: { event: true },
        orderBy: [{ bookedAt: 'desc' }, { id: 'asc' }],
      }),

    async cancel(id, now) {
      try {
        await prisma.$transaction(async (tx) => {
          const [booking] = await tx.booking.updateManyAndReturn({
            where: { id, status: 'CONFIRMED' },
            data: { status: 'CANCELLED', cancelledAt: now },
          });
          if (!booking) throw new Rollback('not-confirmed');
          const { count } = await tx.event.updateMany({
            where: { id: booking.eventId, startsAt: { gt: now } },
            data: { seatsAvailable: { increment: booking.tickets } },
          });
          if (count === 0) throw new Rollback('event-started');
        }, TX_OPTIONS);
        return 'cancelled';
      } catch (error) {
        if (error instanceof Rollback) return error.outcome;
        throw error;
      }
    },
  };
}
