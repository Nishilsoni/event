import type { Event } from '../../generated/prisma/client.js';
import type { Clock } from '../../shared/clock.js';
import { ValidationError } from '../../shared/errors.js';
import type { EventFilters, EventRepository, NewEvent } from './event.repository.js';

export type EventInput = NewEvent;

export interface EventService {
  create(input: EventInput): Promise<Event>;
  /** Upcoming means starting strictly after now: an event starting now has already started. */
  listUpcoming(): Promise<Event[]>;
  /** Upcoming events matching every given filter. */
  search(filters: EventFilters): Promise<Event[]>;
}

export function createEventService(deps: { events: EventRepository; clock: Clock }): EventService {
  const { events, clock } = deps;
  return {
    create(input) {
      assertInFuture(input.startsAt, clock.now());
      return events.create(input);
    },

    listUpcoming: () => events.findUpcoming(clock.now()),

    search: (filters) => events.findUpcoming(clock.now(), filters),
  };
}

/** An event starting exactly now has already started, so it is not in the future. */
function assertInFuture(startsAt: Date, now: Date): void {
  if (startsAt.getTime() <= now.getTime()) {
    throw new ValidationError([{ field: 'startsAt', message: 'must be in the future' }]);
  }
}
