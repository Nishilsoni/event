import { Router } from 'express';
import { requireAdmin } from '../../middleware/requireAdmin.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { bookTicketsSchema } from '../bookings/booking.schema.js';
import type { BookingController } from '../bookings/booking.controller.js';
import type { EventController } from './event.controller.js';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsSchema,
  updateEventSchema,
} from './event.schema.js';

/** Mounted behind authenticate(), so every route here needs a valid token. */
export function createEventRouter(
  controller: EventController,
  bookings: BookingController,
): Router {
  const router = Router();
  router.get('/', controller.list);
  // Registered before any /:id route, so 'search' is never taken for an id.
  router.get('/search', validateQuery(searchEventsSchema), controller.search);
  router.post('/', requireAdmin, validateBody(createEventSchema), controller.create);
  router.put('/:id', requireAdmin, validateBody(updateEventSchema), controller.update);
  router.delete('/:id', requireAdmin, controller.remove);
  router.post('/:id/add-seats', requireAdmin, validateBody(addSeatsSchema), controller.addSeats);
  router.post('/:id/book', validateBody(bookTicketsSchema), bookings.book);
  return router;
}
