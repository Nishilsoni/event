import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { buildDependencies } from './dependencies.js';
import { createPrismaClient } from './shared/prisma.js';

/**
 * Entry for serverless hosting (Vercel): exports the app instead of listening, since the
 * platform owns the port. server.ts stays the entry for local development and `npm start`.
 */
const config = loadConfig({ PORT: '3000', ...process.env });
const prisma = createPrismaClient(config.databaseUrl);

export default createApp(buildDependencies({ prisma, jwt: config.jwt }));
