import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../shared/errors.js';

/** Use after authenticate(): lets only ADMIN callers through. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) throw new UnauthorizedError('UNAUTHENTICATED', 'Authentication required.');
  if (req.user.role !== 'ADMIN') throw new ForbiddenError('FORBIDDEN', 'Admin access required.');
  next();
};
