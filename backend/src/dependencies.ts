import type { AppDependencies } from './app.js';
import type { PrismaClient } from './generated/prisma/client.js';

export interface DependencyOptions {
  prisma: PrismaClient;
  bcryptRounds?: number;
}

export function buildDependencies(_options: DependencyOptions): AppDependencies {
  return {};
}
