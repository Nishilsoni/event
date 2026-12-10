import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { buildDependencies } from './dependencies.js';
import { createPrismaClient } from './shared/prisma.js';

const config = loadConfig(process.env);
const prisma = createPrismaClient(config.databaseUrl);
const app = createApp(buildDependencies({ prisma, jwt: config.jwt }));

app.listen(config.port, (error) => {
  if (error) throw error;
  console.log(`API listening on port ${String(config.port)}`);
});
