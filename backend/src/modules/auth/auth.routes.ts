import { Router } from 'express';
import { validateBody } from '../../middleware/validate.js';
import type { AuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schema.js';

export function createAuthRouter(controller: AuthController): Router {
  const router = Router();
  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  return router;
}
