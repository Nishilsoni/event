import type { Request, Response } from 'express';
import type { Event } from '../../generated/prisma/client.js';
import type { ValidatedQueryRequest, ValidatedRequest } from '../../shared/http.js';
import type {
  AddSeatsBody,
  CreateEventBody,
  SearchEventsQuery,
  UpdateEventBody,
} from './event.schema.js';
import type { EventService } from './event.service.js';

/** The event as the API shows it: money as a two-decimal string, times in UTC ISO 8601. */
export function toEventResponse(event: Event) {
  const { id, code, name, venue, category, startsAt, ticketPrice, seatsAvailable } = event;
  return {
    id,
    code,
    name,
    venue,
    category,
    startsAt,
    ticketPrice: ticketPrice.toFixed(2),
    seatsAvailable,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

export function createEventController(events: EventService) {
  return {
    create: async (req: ValidatedRequest<CreateEventBody>, res: Response) => {
      const event = await events.create(req.body);
      res.status(201).json({ event: toEventResponse(event) });
    },

    list: async (_req: Request, res: Response) => {
      const upcoming = await events.listUpcoming();
      res.json({ events: upcoming.map(toEventResponse) });
    },

    search: async (req: ValidatedQueryRequest<SearchEventsQuery>, res: Response) => {
      const found = await events.search(req.query);
      res.json({ events: found.map(toEventResponse) });
    },

    update: async (req: ValidatedRequest<UpdateEventBody, { id: string }>, res: Response) => {
      const event = await events.update(req.params.id, req.body);
      res.json({ event: toEventResponse(event) });
    },

    remove: async (req: Request<{ id: string }>, res: Response) => {
      await events.remove(req.params.id);
      res.status(204).end();
    },

    addSeats: async (req: ValidatedRequest<AddSeatsBody, { id: string }>, res: Response) => {
      const event = await events.addSeats(req.params.id, req.body.seats);
      res.json({ event: toEventResponse(event) });
    },
  };
}

export type EventController = ReturnType<typeof createEventController>;
