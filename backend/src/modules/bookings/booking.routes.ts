import { Router } from 'express';
import type { BookingController } from './booking.controller.js';

/** Mounted at /api/bookings behind authenticate(). Booking itself lives at POST /api/events/:id/book. */
export function createBookingRouter(controller: BookingController): Router {
  const router = Router();
  router.get('/me', controller.listMine);
  router.post('/:id/cancel', controller.cancel);
  return router;
}
