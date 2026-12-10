import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { AppError, type ErrorDetail } from '../shared/errors.js';

/** Replaces req.body with the parsed value, or rejects the request with 400 VALIDATION_ERROR. */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'The request is invalid.',
        toDetails(result.error),
      );
    }
    req.body = result.data;
    next();
  };
}

function toDetails(error: ZodError): ErrorDetail[] {
  return error.issues.flatMap((issue) => {
    const path = issue.path.map(String);
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...path, key].join('.'),
        message: 'is not allowed',
      }));
    }
    if (path.length === 0) return [{ field: 'body', message: 'must be a JSON object' }];
    return [{ field: path.join('.'), message: issue.message }];
  });
}
