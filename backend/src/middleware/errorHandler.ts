import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../shared/errors.js';

export const notFound: RequestHandler = (req) => {
  throw new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} not found.`);
};

/** Sends every error as { error: { code, message, details } }. Unexpected errors are logged, never exposed. */
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const { status, code, message, details } = toAppError(error);
  res.status(status).json({ error: { code, message, details } });
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  // express.json() marks its own failures with a `type`.
  switch (bodyParserErrorType(error)) {
    case 'entity.parse.failed':
      return new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
    case 'entity.too.large':
      return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
  }

  console.error(error);
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong.');
}

function bodyParserErrorType(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'type' in error) {
    return typeof error.type === 'string' ? error.type : undefined;
  }
  return undefined;
}
