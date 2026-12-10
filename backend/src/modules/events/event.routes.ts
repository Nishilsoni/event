import { Router } from 'express';
import { requireAdmin } from '../../middleware/requireAdmin.js';
import { validateBody } from '../../middleware/validate.js';
import type { EventController } from './event.controller.js';
import { createEventSchema } from './event.schema.js';

/** Mounted behind authenticate(), so every route here needs a valid token. */
export function createEventRouter(controller: EventController): Router {
  const router = Router();
  router.get('/', controller.list);
  router.post('/', requireAdmin, validateBody(createEventSchema), controller.create);
  return router;
}
