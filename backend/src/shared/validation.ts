import { z } from 'zod';

/** An error message that says whether the value was missing or of the wrong kind. */
export const missingOr =
  (expected: string) =>
  (issue: { input?: unknown }): string =>
    issue.input === undefined ? 'is required' : `must be ${expected}`;

/** A string field. Never coerced, so 42 is rejected rather than turned into "42". */
export const text = () => z.string({ error: missingOr('a string') });

/** True for the 8-4-4-4-12 hex form PostgreSQL accepts as a uuid. */
export const isUuid = (value: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
