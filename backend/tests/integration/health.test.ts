import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';

describe('GET /api/health', () => {
  const { app, prisma } = createTestContext();
  afterAll(() => prisma.$disconnect());

  it('responds 200 with status ok', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
