import { z } from 'zod';
import { EventCategory } from '../../generated/prisma/client.js';
import { missingOr, text } from '../../shared/validation.js';

const label = (max: number) =>
  text()
    .trim()
    .min(1, { error: 'must not be blank' })
    .max(max, { error: `must be at most ${String(max)} characters` });

const categories = Object.values(EventCategory).join(', ');

export const createEventSchema = z.strictObject({
  code: text()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,20}$/, {
      error: 'must be 3-20 letters, digits, hyphens or underscores',
    }),
  name: label(200),
  venue: label(200),
  category: z.enum(EventCategory, { error: missingOr(`one of ${categories}`) }),
  startsAt: z.iso
    .datetime({
      offset: true,
      error: missingOr('an ISO 8601 date-time with a time zone, e.g. 2030-02-14T19:30:00+05:30'),
    })
    .transform((value) => new Date(value)),
  // A JSON number, kept as its exact decimal text for storage; never used in float arithmetic.
  ticketPrice: z.number({ error: missingOr('a number') }).transform(String),
  seatsAvailable: z.number({ error: missingOr('a whole number') }),
});

export type CreateEventBody = z.output<typeof createEventSchema>;
