import type { AppDependencies } from './app.js';
import type { PrismaClient } from './generated/prisma/client.js';
import type { Clock } from './shared/clock.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createBcryptHasher } from './modules/auth/password.js';
import { createUserRepository } from './modules/auth/user.repository.js';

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
  bcryptRounds = 12,
}: DependencyOptions): AppDependencies {
  return {
    authService: createAuthService({
      users: createUserRepository(prisma),
      hasher: createBcryptHasher(bcryptRounds),
    }),
  };
}
