import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { type ErrorDetail, ValidationError } from '../shared/errors.js';

/** Replaces req.body with the parsed value, or rejects the request with 400 VALIDATION_ERROR. */
export function validateBody(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    req.body = parse(schema, req.body);
    next();
  };
}

/** Replaces req.query with the parsed value, or rejects the request with 400 VALIDATION_ERROR. */
export function validateQuery(schema: ZodType): RequestHandler {
  return (req, _res, next) => {
    // Express 5 exposes req.query through a getter, so define the parsed value over it.
    Object.defineProperty(req, 'query', {
      value: parse(schema, req.query),
      configurable: true,
      enumerable: true,
      writable: true,
    });
    next();
  };
}

function parse(schema: ZodType, value: unknown): unknown {
  const result = schema.safeParse(value);
  if (!result.success) throw new ValidationError(toDetails(result.error));
  return result.data;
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
