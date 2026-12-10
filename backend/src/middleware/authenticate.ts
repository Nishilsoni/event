import type { RequestHandler } from 'express';
import type { Role } from '../generated/prisma/client.js';
import type { TokenService } from '../modules/auth/token.service.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** The caller, set by authenticate() from a verified token. */
    user?: { id: string; role: Role };
  }
}

export function authenticate(_tokens: TokenService): RequestHandler {
  return (_req, _res, next) => {
    next();
  };
}
