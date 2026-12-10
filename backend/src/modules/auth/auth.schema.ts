import { z } from 'zod';

/** A string whose error says whether it was missing or the wrong type. Never coerced. */
const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'is required' : 'must be a string') });

const email = text()
  .trim()
  .toLowerCase()
  .max(254, { error: 'must be at most 254 characters' })
  .pipe(z.email({ error: 'must be a valid email address' }));

export const registerSchema = z.strictObject({
  name: text()
    .trim()
    .min(1, { error: 'must not be blank' })
    .max(100, { error: 'must be at most 100 characters' }),
  email,
  password: text()
    .min(8, { error: 'must be at least 8 characters' })
    // bcrypt ignores everything after 72 bytes, so a longer password would be silently weakened.
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
      error: 'must be at most 72 bytes',
    }),
});

export type RegisterBody = z.output<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email,
  password: text().min(1, { error: 'is required' }),
});

export type LoginBody = z.output<typeof loginSchema>;
