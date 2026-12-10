import express from 'express';
import request from 'supertest';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { AppError } from '../../src/shared/errors.js';
import { createTestContext } from '../helpers/context.js';

describe('error responses', () => {
  const { app, prisma } = createTestContext();
  afterAll(() => prisma.$disconnect());
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers an unknown route with 404 in the standard error shape', async () => {
    const response = await request(app).get('/api/no-such-route');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Route GET /api/no-such-route not found.', details: [] },
    });
  });

  it('rejects a malformed JSON body with 400', async () => {
    const response = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send('{"name": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON.', details: [] },
    });
  });

  it('rejects a JSON body over 100 kB with 413', async () => {
    const response = await request(app)
      .post('/api/anything')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ padding: 'x'.repeat(110_000) }));

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('sends an AppError with its status, code, message and details', async () => {
    const app = express();
    app.get('/fails', () => {
      throw new AppError(409, 'SOMETHING_TAKEN', 'That is taken.', [
        { field: 'code', message: 'is taken' },
      ]);
    });
    app.use(errorHandler);

    const response = await request(app).get('/fails');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'SOMETHING_TAKEN',
        message: 'That is taken.',
        details: [{ field: 'code', message: 'is taken' }],
      },
    });
  });

  it('hides unexpected errors behind a generic 500 and logs them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = express();
    app.get('/crashes', () => {
      throw new Error('connection string with password in it');
    });
    app.use(errorHandler);

    const response = await request(app).get('/crashes');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', details: [] },
    });
    expect(JSON.stringify(response.body)).not.toContain('password');
    expect(log).toHaveBeenCalled();
  });
});
