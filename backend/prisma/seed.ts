import { parseAdminEnv, seedAdmin } from '../src/modules/auth/admin.seed.js';
import { createBcryptHasher } from '../src/modules/auth/password.js';
import { createUserRepository } from '../src/modules/auth/user.repository.js';
import { createPrismaClient } from '../src/shared/prisma.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required to seed the database.');
const admin = parseAdminEnv(process.env);

const prisma = createPrismaClient(databaseUrl);
try {
  const users = createUserRepository(prisma);
  const seeded = await seedAdmin({ users, hasher: createBcryptHasher(12) }, admin);
  console.log(`Admin account ready: ${seeded.email}`);
} finally {
  await prisma.$disconnect();
}
