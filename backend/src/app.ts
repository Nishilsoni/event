import express, { type Express } from 'express';
import { authenticate } from './middleware/authenticate.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createAuthController } from './modules/auth/auth.controller.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';
import type { TokenService } from './modules/auth/token.service.js';
import { createEventController } from './modules/events/event.controller.js';
import { createEventRouter } from './modules/events/event.routes.js';
import type { EventService } from './modules/events/event.service.js';

export interface AppDependencies {
  authService: AuthService;
  tokenService: TokenService;
  eventService: EventService;
}

export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', createAuthRouter(createAuthController(deps.authService)));
  app.use(
    '/api/events',
    authenticate(deps.tokenService),
    createEventRouter(createEventController(deps.eventService)),
  );

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
