import type { ErrorRequestHandler, RequestHandler } from 'express';

export const notFound: RequestHandler = (_req, _res, next) => {
  next();
};

export const errorHandler: ErrorRequestHandler = (error, _req, _res, next) => {
  next(error);
};
