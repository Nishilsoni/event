import type { AppDependencies } from './app.js';
import type { PrismaClient } from './generated/prisma/client.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createBcryptHasher } from './modules/auth/password.js';
import { createTokenService } from './modules/auth/token.service.js';
import { createUserRepository } from './modules/auth/user.repository.js';
import { createBookingRepository } from './modules/bookings/booking.repository.js';
import { createBookingService } from './modules/bookings/booking.service.js';
import { createEventRepository } from './modules/events/event.repository.js';
import { createEventService } from './modules/events/event.service.js';
import { type Clock, systemClock } from './shared/clock.js';

export interface DependencyOptions {
  prisma: PrismaClient;
  jwt: { secret: string; expiresInSeconds: number };
  clock?: Clock;
  /** bcrypt cost factor; 12 in production, lowered in tests for speed. */
  bcryptRounds?: number;
}

/** Wires repositories into services. The single place where the object graph is built. */
export function buildDependencies({
  prisma,
  jwt,
  clock = systemClock,
  bcryptRounds = 12,
}: DependencyOptions): AppDependencies {
  const tokens = createTokenService({ ...jwt, clock });
  const events = createEventRepository(prisma);
  return {
    authService: createAuthService({
      users: createUserRepository(prisma),
      hasher: createBcryptHasher(bcryptRounds),
      tokens,
    }),
    tokenService: tokens,
    eventService: createEventService({ events, clock }),
    bookingService: createBookingService({
      bookings: createBookingRepository(prisma),
      events,
      clock,
    }),
  };
}
