import express, { type Express } from 'express';
import { errorHandler, notFound } from './middleware/errorHandler.js';

export type AppDependencies = Record<string, never>;

export function createApp(_deps: AppDependencies): Express {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
