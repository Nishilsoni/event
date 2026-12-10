import express, { type Express } from 'express';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createAuthController } from './modules/auth/auth.controller.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';

export interface AppDependencies {
  authService: AuthService;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(createAuthController(deps.authService)));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
