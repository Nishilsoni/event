import type { Request, Response } from 'express';
import type { LoginBody, RegisterBody } from './auth.schema.js';
import type { AuthService } from './auth.service.js';

/** Bodies reaching these handlers have already passed validateBody with the matching schema. */
type ValidatedRequest<Body> = Request<Record<string, string>, unknown, Body>;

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
