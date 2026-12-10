import type { Event } from '../../generated/prisma/client.js';
import type { EventRepository, NewEvent } from './event.repository.js';

export type EventInput = NewEvent;

export interface EventService {
  create(input: EventInput): Promise<Event>;
}

export function createEventService(deps: { events: EventRepository }): EventService {
  const { events } = deps;
  return {
    create: (input) => events.create(input),
  };
}
