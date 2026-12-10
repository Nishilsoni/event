import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 7 no longer reads .env itself. Load it when present; CI and hosts set real variables.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // Run with `npm run db:seed`; Prisma 7 no longer seeds automatically after migrations.
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Read directly rather than with env(), so `prisma generate` works where DATABASE_URL is unset.
    url: process.env.DATABASE_URL ?? '',
  },
});
