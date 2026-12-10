import type { Clock } from '../../shared/clock.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../shared/errors.js';
import { isUuid } from '../../shared/validation.js';
import type { EventRepository } from '../events/event.repository.js';
import type { BookingRepository, BookingWithEvent } from './booking.repository.js';

export interface BookingService {
  book(userId: string, eventId: string, tickets: number): Promise<BookingWithEvent>;
  listMine(userId: string): Promise<BookingWithEvent[]>;
  /** Only the booking's owner may cancel it, admins included, and only before the event starts. */
  cancel(userId: string, bookingId: string): Promise<BookingWithEvent>;
}

export function createBookingService(deps: {
  bookings: BookingRepository;
  events: EventRepository;
  clock: Clock;
}): BookingService {
  const { bookings, events, clock } = deps;

  return {
    async book(userId, eventId, tickets) {
      if (!isUuid(eventId)) throw eventNotFound();
      const now = clock.now();
      const booking = await bookings.book({ userId, eventId, tickets, now });
      if (booking) return booking;

      // Nothing was written; read the event to say why.
      const event = await events.findById(eventId);
      if (!event || event.deletedAt) throw eventNotFound();
      if (event.startsAt.getTime() <= now.getTime()) throw eventStarted();
      throw insufficientSeats(event.seatsAvailable);
    },

    listMine: (userId) => bookings.findByUser(userId),

    async cancel(userId, bookingId) {
      if (!isUuid(bookingId)) throw bookingNotFound();
      const booking = await bookings.findById(bookingId);
      if (!booking) throw bookingNotFound();
      if (booking.userId !== userId) {
        throw new ForbiddenError('NOT_BOOKING_OWNER', 'You can only cancel your own bookings.');
      }
      if (booking.status === 'CANCELLED') throw alreadyCancelled();

      const now = clock.now();
      if (booking.event.startsAt.getTime() <= now.getTime()) throw eventStarted();

      const outcome = await bookings.cancel(bookingId, now);
      if (outcome === 'not-confirmed') throw alreadyCancelled();
      if (outcome === 'event-started') throw eventStarted();
      const cancelled = await bookings.findById(bookingId);
      if (!cancelled) throw bookingNotFound();
      return cancelled;
    },
  };
}

const eventNotFound = () => new NotFoundError('EVENT_NOT_FOUND', 'Event not found.');
const bookingNotFound = () => new NotFoundError('BOOKING_NOT_FOUND', 'Booking not found.');
const eventStarted = () => new ConflictError('EVENT_STARTED', 'This event has already started.');
const alreadyCancelled = () =>
  new ConflictError('BOOKING_ALREADY_CANCELLED', 'This booking is already cancelled.');

function insufficientSeats(available: number): ConflictError {
  if (available === 0) return new ConflictError('SOLD_OUT', 'This event is sold out.');
  const seats = available === 1 ? '1 seat is' : `${String(available)} seats are`;
  return new ConflictError('INSUFFICIENT_SEATS', `Only ${seats} available.`);
}
