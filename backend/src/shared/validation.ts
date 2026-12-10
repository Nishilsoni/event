import { z } from 'zod';

/** An error message that says whether the value was missing or of the wrong kind. */
export const missingOr =
  (expected: string) =>
  (issue: { input?: unknown }): string =>
    issue.input === undefined ? 'is required' : `must be ${expected}`;

/** A string field. Never coerced, so 42 is rejected rather than turned into "42". */
export const text = () => z.string({ error: missingOr('a string') });
