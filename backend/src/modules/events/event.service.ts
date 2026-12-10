import type { Event } from '../../generated/prisma/client.js';
import type { Clock } from '../../shared/clock.js';
import { ConflictError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { isUuid } from '../../shared/validation.js';
import type { EventChanges, EventFilters, EventRepository, NewEvent } from './event.repository.js';

export type EventInput = NewEvent;

export interface EventService {
  create(input: EventInput): Promise<Event>;
  /** Upcoming means starting strictly after now: an event starting now has already started. */
  listUpcoming(): Promise<Event[]>;
  /** Upcoming events matching every given filter. */
  search(filters: EventFilters): Promise<Event[]>;
  /** Replaces the editable fields of an event that has not started. */
  update(id: string, changes: EventChanges): Promise<Event>;
  /** Soft delete: the event leaves every listing but its row, and its code, are kept. */
  remove(id: string): Promise<void>;
}

export function createEventService(deps: { events: EventRepository; clock: Clock }): EventService {
  const { events, clock } = deps;

  /** Explains why a conditional write matched no row: missing, deleted, or started. */
  async function whyUnchanged(id: string, now: Date): Promise<Error> {
    const event = await events.findById(id);
    if (!event || event.deletedAt) return eventNotFound();
    if (event.startsAt.getTime() <= now.getTime()) return eventStarted();
    // Deleted and started are permanent states, so a fresh read always explains a miss.
    return new Error(`Event ${id} matched no row although it is upcoming`);
  }

  return {
    create(input) {
      assertInFuture(input.startsAt, clock.now());
      return events.create(input);
    },

    listUpcoming: () => events.findUpcoming(clock.now()),

    search: (filters) => events.findUpcoming(clock.now(), filters),

    async update(id, changes) {
      const now = clock.now();
      assertInFuture(changes.startsAt, now);
      if (!isUuid(id)) throw eventNotFound();

      const updated = await events.updateUpcoming(id, now, changes);
      if (updated) return updated;
      throw await whyUnchanged(id, now);
    },

    async remove(id) {
      if (!isUuid(id)) throw eventNotFound();
      // A started event may be deleted too: its history stays, only the listing goes.
      const deleted = await events.softDelete(id, clock.now());
      if (!deleted) throw eventNotFound();
    },
  };
}

const eventNotFound = () => new NotFoundError('EVENT_NOT_FOUND', 'Event not found.');
const eventStarted = () => new ConflictError('EVENT_STARTED', 'This event has already started.');

/** An event starting exactly now has already started, so it is not in the future. */
function assertInFuture(startsAt: Date, now: Date): void {
  if (startsAt.getTime() <= now.getTime()) {
    throw new ValidationError([{ field: 'startsAt', message: 'must be in the future' }]);
  }
}
