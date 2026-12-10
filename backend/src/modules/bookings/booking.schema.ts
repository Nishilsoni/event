import { z } from 'zod';
import { missingOr } from '../../shared/validation.js';

/**
 * Most tickets in one booking. Keeps the total within Decimal(14,2) even at the highest
 * ticket price (99,999,999.99 x 10,000 < 10^12).
 */
export const MAX_TICKETS_PER_BOOKING = 10_000;

export const bookTicketsSchema = z.strictObject({
  tickets: z
    .number({ error: missingOr('a number') })
    .int({ error: 'must be a whole number' })
    .min(1, { error: 'must be at least 1' })
    .max(MAX_TICKETS_PER_BOOKING, { error: 'must be at most 10,000' }),
});

export type BookTicketsBody = z.output<typeof bookTicketsSchema>;
