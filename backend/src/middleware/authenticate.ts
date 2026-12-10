import type { RequestHandler } from 'express';
import type { Role } from '../generated/prisma/client.js';
import type { TokenService } from '../modules/auth/token.service.js';
import { UnauthorizedError } from '../shared/errors.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** The caller, set by authenticate() from a verified token. */
    user?: { id: string; role: Role };
  }
}

/** Requires `Authorization: Bearer <token>` with a valid token, and sets req.user. */
export function authenticate(tokens: TokenService): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) throw new UnauthorizedError('UNAUTHENTICATED', 'Authentication required.');

    const { userId, role } = await tokens.verify(token);
    req.user = { id: userId, role };
    next();
  };
}
