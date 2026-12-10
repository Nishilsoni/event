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

/** The fields PUT replaces; seats are deliberately absent. */
export type EventChanges = Omit<NewEvent, 'seatsAvailable'>;

export interface EventFilters {
  name?: string | undefined;
  venue?: string | undefined;
  category?: EventCategory | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
  /** Decimal strings, compared exactly. */
  minPrice?: string | undefined;
  maxPrice?: string | undefined;
}

export interface EventRepository {
  /** Throws ConflictError CODE_TAKEN if any event, deleted or not, has this code. */
  create(event: NewEvent): Promise<Event>;
  /**
   * Events starting after `now` that are not deleted and match every given filter,
   * soonest first, ties by code. Ranges are inclusive; name and venue match any part, any case.
   */
  findUpcoming(now: Date, filters?: EventFilters): Promise<Event[]>;
  findById(id: string): Promise<Event | null>;
  /**
   * Applies the changes only if the event exists, is not deleted and starts after `now`,
   * checked in the same statement as the write. Returns null when nothing matched.
   * Throws ConflictError CODE_TAKEN if another event, deleted or not, has the new code.
   */
  updateUpcoming(id: string, now: Date, changes: EventChanges): Promise<Event | null>;
  /**
   * Marks the event deleted at `now` if it is not deleted already, checked in the same
   * statement as the write. If the event has not started, its confirmed bookings are cancelled
   * in the same transaction. Returns false when nothing matched. The row and its code stay.
   */
  softDelete(id: string, now: Date): Promise<boolean>;
  /**
   * Adds `seats` only if the event exists, is not deleted, starts after `now` and would end
   * with at most `cap` seats, checked in the same statement as the increment.
   * Returns null when nothing matched.
   */
  addSeats(id: string, now: Date, seats: number, cap: number): Promise<Event | null>;
}

export function createEventRepository(prisma: PrismaClient): EventRepository {
  return {
    create: (event) => withUniqueCode(prisma.event.create({ data: event })),

    findUpcoming: (now, filters = {}) =>
      prisma.event.findMany({
        where: {
          deletedAt: null,
          startsAt: { gt: now, gte: filters.from, lte: filters.to },
          name: containsText(filters.name),
          venue: containsText(filters.venue),
          category: filters.category,
          ticketPrice: { gte: filters.minPrice, lte: filters.maxPrice },
        },
        orderBy: [{ startsAt: 'asc' }, { code: 'asc' }],
      }),

    findById: (id) => prisma.event.findUnique({ where: { id } }),

    async updateUpcoming(id, now, changes) {
      const [updated] = await withUniqueCode(
        prisma.event.updateManyAndReturn({
          where: { id, deletedAt: null, startsAt: { gt: now } },
          data: changes,
        }),
      );
      return updated ?? null;
    },

    softDelete: (id, now) =>
      prisma.$transaction(async (tx) => {
        const [deleted] = await tx.event.updateManyAndReturn({
          where: { id, deletedAt: null },
          data: { deletedAt: now },
        });
        if (!deleted) return false;
        // A started event's bookings are history and stay as they are.
        if (deleted.startsAt.getTime() > now.getTime()) {
          await tx.booking.updateMany({
            where: { eventId: id, status: 'CONFIRMED' },
            data: { status: 'CANCELLED', cancelledAt: now },
          });
        }
        return true;
      }),

    async addSeats(id, now, seats, cap) {
      const [updated] = await prisma.event.updateManyAndReturn({
        where: {
          id,
          deletedAt: null,
          startsAt: { gt: now },
          seatsAvailable: { lte: cap - seats },
        },
        data: { seatsAvailable: { increment: seats } },
      });
      return updated ?? null;
    },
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

/**
 * A case-insensitive "contains" filter. Prisma passes the text to ILIKE without escaping,
 * so % and _ would act as wildcards; escape them (and the escape character) first.
 */
function containsText(text: string | undefined) {
  if (!text) return undefined;
  return { contains: text.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
}
