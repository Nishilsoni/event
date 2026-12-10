import { Router } from 'express';
import { requireAdmin } from '../../middleware/requireAdmin.js';
import type { EventController } from './event.controller.js';

/** Mounted behind authenticate(), so every route here needs a valid token. */
export function createEventRouter(controller: EventController): Router {
  const router = Router();
  router.post('/', requireAdmin, controller.create);
  return router;
}
