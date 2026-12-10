import { z } from 'zod';

const required = () =>
  z.string({ error: 'is required' }).trim().min(1, { error: 'is required', abort: true });

/** A digits-only string turned into a number; no coercion, so "1e3" or " 4 2" are rejected. */
const wholeNumber = (message: string, isValid: (value: number) => boolean) =>
  required()
    .regex(/^\d+$/, { error: message })
    .transform(Number)
    .refine(isValid, { error: message });

const postgresUrl = required().refine(
  (value) => URL.canParse(value) && ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
  { error: 'must be a PostgreSQL connection URL (postgresql://...)' },
);

const envSchema = z.object({
  PORT: wholeNumber(
    'must be a whole number from 1 to 65535',
    (value) => value >= 1 && value <= 65535,
  ),
  DATABASE_URL: postgresUrl,
  // HS256 signs with this secret; 32 characters gives at least 256 bits.
  JWT_SECRET: required().min(32, { error: 'must be at least 32 characters' }),
  JWT_EXPIRES_IN_SECONDS: wholeNumber(
    'must be a positive whole number of seconds',
    (value) => value >= 1,
  ).default(3600),
});

export interface Config {
  port: number;
  databaseUrl: string;
  jwt: { secret: string; expiresInSeconds: number };
}

/** Validates the environment once at startup and throws, listing every problem, if it is invalid. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
  }
  const { PORT, DATABASE_URL, JWT_SECRET, JWT_EXPIRES_IN_SECONDS } = result.data;
  return {
    port: PORT,
    databaseUrl: DATABASE_URL,
    jwt: { secret: JWT_SECRET, expiresInSeconds: JWT_EXPIRES_IN_SECONDS },
  };
}
