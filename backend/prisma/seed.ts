import { parseAdminEnv, seedAdmin } from '../src/modules/auth/admin.seed.js';
import { createBcryptHasher } from '../src/modules/auth/password.js';
import { createUserRepository } from '../src/modules/auth/user.repository.js';
import { createPrismaClient } from '../src/shared/prisma.js';
import { seedDemoData } from './demo-data.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required to seed the database.');
const admin = parseAdminEnv(process.env);

const prisma = createPrismaClient(databaseUrl);
try {
  const users = createUserRepository(prisma);
  const hasher = createBcryptHasher(12);
  const seeded = await seedAdmin({ users, hasher }, admin);
  console.log(`Admin account ready: ${seeded.email}`);
  // SEED_DEMO_DATA=false creates only the admin, e.g. for a production database.
  if (process.env.SEED_DEMO_DATA !== 'false') {
    const demo = await seedDemoData(prisma, hasher);
    console.log(`Demo data ready: ${String(demo.events)} events, user ${demo.user}`);
  }
} finally {
  await prisma.$disconnect();
}
