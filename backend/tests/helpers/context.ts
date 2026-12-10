import { createApp } from '../../src/app.js';
import { buildDependencies } from '../../src/dependencies.js';
import { createTestPrisma } from './database.js';

/** The real app wired to the test database. bcrypt runs at its minimum cost to keep tests fast. */
export function createTestContext() {
  const prisma = createTestPrisma();
  const app = createApp(buildDependencies({ prisma, bcryptRounds: 4 }));
  return { app, prisma };
}
