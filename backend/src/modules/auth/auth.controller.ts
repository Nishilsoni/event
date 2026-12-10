import type { Response } from 'express';
import type { ValidatedRequest } from '../../shared/http.js';
import type { LoginBody, RegisterBody } from './auth.schema.js';
import type { AuthService } from './auth.service.js';

export function createAuthController(auth: AuthService) {
  return {
    register: async (req: ValidatedRequest<RegisterBody>, res: Response) => {
      const user = await auth.register(req.body);
      res.status(201).json({ user });
    },

    login: async (req: ValidatedRequest<LoginBody>, res: Response) => {
      res.json(await auth.login(req.body));
    },
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
