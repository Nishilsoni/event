import type { Request, Response } from 'express';
import type { AuthService, RegisterInput } from './auth.service.js';

export function createAuthController(auth: AuthService) {
  return {
    register: async (req: Request, res: Response) => {
      const user = await auth.register(req.body as RegisterInput);
      res.status(201).json({ user });
    },
  };
}

export type AuthController = ReturnType<typeof createAuthController>;
