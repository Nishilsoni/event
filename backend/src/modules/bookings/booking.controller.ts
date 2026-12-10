import type { Request, Response } from 'express';
import type { ValidatedRequest } from '../../shared/http.js';
import type { BookingWithEvent } from './booking.repository.js';
import type { BookTicketsBody } from './booking.schema.js';
import type { BookingService } from './booking.service.js';

/** Money as two-decimal strings; the event as it is now, with a flag if it was deleted. */
export function toBookingResponse(booking: BookingWithEvent) {
  const { event } = booking;
  return {
    id: booking.id,
    tickets: booking.tickets,
    unitPrice: booking.unitPrice.toFixed(2),
    totalPrice: booking.totalPrice.toFixed(2),
    status: booking.status,
    bookedAt: booking.bookedAt,
    cancelledAt: booking.cancelledAt,
    event: {
      id: event.id,
      code: event.code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: event.startsAt,
      deleted: event.deletedAt !== null,
    },
  };
}

/** Routes using this controller sit behind authenticate(), so req.user is set. */
function userId(req: Request): string {
  if (!req.user) throw new Error('authenticate() must run before booking routes');
  return req.user.id;
}

export function createBookingController(bookings: BookingService) {
  return {
    book: async (req: ValidatedRequest<BookTicketsBody, { id: string }>, res: Response) => {
      const booking = await bookings.book(userId(req), req.params.id, req.body.tickets);
      res.status(201).json({ booking: toBookingResponse(booking) });
    },

    listMine: async (req: Request, res: Response) => {
      const mine = await bookings.listMine(userId(req));
      res.json({ bookings: mine.map(toBookingResponse) });
    },

    cancel: async (req: Request<{ id: string }>, res: Response) => {
      const booking = await bookings.cancel(userId(req), req.params.id);
      res.json({ booking: toBookingResponse(booking) });
    },
  };
}

export type BookingController = ReturnType<typeof createBookingController>;
