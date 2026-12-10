import { createApp } from '../../src/app.js';
import { buildDependencies } from '../../src/dependencies.js';
import { FakeClock } from './clock.js';
import { createTestPrisma } from './database.js';

export const TEST_JWT = {
  secret: 'test-only-secret-that-is-at-least-32-chars',
  expiresInSeconds: 3600,
};

/**
 * The real app wired to the test database, with a fake clock the test controls.
 * bcrypt runs at its minimum cost to keep tests fast.
 */
export function createTestContext() {
  const prisma = createTestPrisma();
  const clock = new FakeClock(new Date('2030-01-15T09:00:00.000Z'));
  const app = createApp(buildDependencies({ prisma, clock, jwt: TEST_JWT, bcryptRounds: 4 }));
  return { app, prisma, clock };
}
