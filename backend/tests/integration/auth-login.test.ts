import { jwtVerify } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { TEST_JWT, createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';

const { app, prisma, clock } = createTestContext();

const asha = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse' };
const login = (body?: object) => request(app).post('/api/auth/login').send(body);

let ashaId: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  const response = await request(app).post('/api/auth/register').send(asha);
  ashaId = response.body.user.id;
});
afterAll(() => prisma.$disconnect());

describe('POST /api/auth/login', () => {
  it('returns a token and the user, without the password, for the right credentials', async () => {
    const response = await login({ email: asha.email, password: asha.password });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      token: expect.any(String),
      user: {
        id: ashaId,
        name: 'Asha Rao',
        email: 'asha@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/password|correct-horse/i);
  });

  it('issues an HS256 token for the user that expires after the configured lifetime', async () => {
    const response = await login({ email: asha.email, password: asha.password });
    expect(response.status).toBe(200);

    const { payload, protectedHeader } = await jwtVerify(
      response.body.token,
      new TextEncoder().encode(TEST_JWT.secret),
      { algorithms: ['HS256'], currentDate: clock.now() },
    );
    const issuedAt = Math.floor(clock.now().getTime() / 1000);
    expect(protectedHeader.alg).toBe('HS256');
    expect(payload).toEqual({
      sub: ashaId,
      role: 'USER',
      iat: issuedAt,
      exp: issuedAt + TEST_JWT.expiresInSeconds,
    });
  });

  it('accepts the email in any case and with surrounding spaces', async () => {
    const response = await login({ email: '  ASHA@Example.com ', password: asha.password });

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(ashaId);
  });
});
