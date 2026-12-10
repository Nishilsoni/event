import { z } from 'zod';

const required = () =>
  z.string({ error: 'is required' }).trim().min(1, { error: 'is required', abort: true });

const portMessage = 'must be a whole number from 1 to 65535';
const port = required()
  .regex(/^\d+$/, { error: portMessage })
  .transform(Number)
  .refine((value) => value >= 1 && value <= 65535, { error: portMessage });

const envSchema = z.object({
  PORT: port,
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
  return { port: result.data.PORT, databaseUrl: '', jwt: { secret: '', expiresInSeconds: 0 } };
}
