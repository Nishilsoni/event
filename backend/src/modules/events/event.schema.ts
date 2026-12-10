import { z } from 'zod';
import { EventCategory, Prisma } from '../../generated/prisma/client.js';
import { missingOr, text } from '../../shared/validation.js';

const label = (max: number) =>
  text()
    .trim()
    .min(1, { error: 'must not be blank' })
    .max(max, { error: `must be at most ${String(max)} characters` });

const categories = Object.values(EventCategory).join(', ');

/** Most seats an event can have available, which keeps seat arithmetic far from integer overflow. */
export const MAX_SEATS = 1_000_000;

/** A whole number of seats from `min` to MAX_SEATS, sent as a JSON number. */
const seatCount = (min: number, belowMin: string) =>
  z
    .number({ error: missingOr('a number') })
    .int({ error: 'must be a whole number' })
    .min(min, { error: belowMin })
    .max(MAX_SEATS, { error: 'must be at most 1,000,000' });

/**
 * INR amount sent as a JSON number. Its shortest decimal text (what JSON.stringify would write)
 * must have at most two decimals; that text is what gets stored, so no float arithmetic happens.
 */
const price = z
  .number({ error: missingOr('a number') })
  .min(0, { error: 'must not be negative' })
  .max(99_999_999.99, { error: 'must be at most 99999999.99' })
  .refine((value) => /^-?\d+(\.\d{1,2})?$/.test(String(value)), {
    error: 'must have at most 2 decimal places',
  })
  .transform(String);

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
  ticketPrice: price,
  seatsAvailable: seatCount(0, 'must not be negative'),
});

export type CreateEventBody = z.output<typeof createEventSchema>;

/** PUT replaces every editable field. Seats are not editable here: they change only by booking, cancelling or adding seats. */
export const updateEventSchema = createEventSchema.omit({ seatsAvailable: true });

export type UpdateEventBody = z.output<typeof updateEventSchema>;

export const addSeatsSchema = z.strictObject({ seats: seatCount(1, 'must be at least 1') });

export type AddSeatsBody = z.output<typeof addSeatsSchema>;

const isoDateTime = () =>
  z.iso
    .datetime({
      offset: true,
      error: missingOr('an ISO 8601 date-time with a time zone, e.g. 2030-02-14T19:30:00+05:30'),
    })
    .transform((value) => new Date(value));

/** A query-string amount in INR: digits with up to two decimals, kept as text for exact comparison. */
const queryPrice = text().regex(/^\d{1,8}(\.\d{1,2})?$/, {
  error: 'must be an amount from 0 to 99999999.99 with at most 2 decimal places',
});

/** A blank query value, as a cleared form field sends it, counts as not given. */
const optionalParam = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  );

export const searchEventsSchema = z
  .strictObject({
    name: optionalParam(text().trim()),
    venue: optionalParam(text().trim()),
    category: optionalParam(z.enum(EventCategory, { error: missingOr(`one of ${categories}`) })),
    from: optionalParam(isoDateTime()),
    to: optionalParam(isoDateTime()),
    minPrice: optionalParam(queryPrice),
    maxPrice: optionalParam(queryPrice),
  })
  .refine(({ from, to }) => !from || !to || from.getTime() <= to.getTime(), {
    path: ['to'],
    error: 'must not be before from',
  })
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined ||
      maxPrice === undefined ||
      new Prisma.Decimal(minPrice).lte(maxPrice),
    { path: ['maxPrice'], error: 'must not be less than minPrice' },
  );

export type SearchEventsQuery = z.output<typeof searchEventsSchema>;
