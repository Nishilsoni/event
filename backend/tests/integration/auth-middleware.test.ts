import express from 'express';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { authenticate } from '../../src/middleware/authenticate.js';
import { errorHandler } from '../../src/middleware/errorHandler.js';
import { requireAdmin } from '../../src/middleware/requireAdmin.js';
import { createTokenService } from '../../src/modules/auth/token.service.js';
import { TEST_JWT, createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { createAdminAndLogin, registerAndLogin } from '../helpers/users.js';

const { app, prisma, clock } = createTestContext();
const tokens = createTokenService({ ...TEST_JWT, clock });

// A minimal app that puts the real middleware and error handler in front of a handler.
const probe = express();
probe.get('/protected', authenticate(tokens), (req, res) => {
  res.json({ user: req.user });
});
probe.get('/admin-only', authenticate(tokens), requireAdmin, (_req, res) => {
  res.json({ ok: true });
});
probe.use(errorHandler);

const callWith = (authorization?: string) => {
  const call = request(probe).get('/protected');
  return authorization === undefined ? call : call.set('Authorization', authorization);
};

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe('authenticate', () => {
  it('lets a request with a valid token through and identifies the caller', async () => {
    const asha = await registerAndLogin(app);

    const response = await callWith(`Bearer ${asha.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: { id: asha.id, role: 'USER' } });
  });

  it.each([
    ['no Authorization header', undefined],
    ['an empty Authorization header', ''],
    ['another scheme', 'Basic YXNoYTpjb3JyZWN0LWhvcnNl'],
    ['Bearer with no token', 'Bearer '],
  ])('rejects %s with 401 UNAUTHENTICATED', async (_label, authorization) => {
    const response = await callWith(authorization);

    expect(response.status).toBe(401);
    expect(response.body.error).toEqual({
      code: 'UNAUTHENTICATED',
      message: 'Authentication required.',
      details: [],
    });
  });

  describe('rejects with 401 INVALID_TOKEN', () => {
    const expectInvalid = async (token: string) => {
      const response = await callWith(`Bearer ${token}`);
      expect(response.status).toBe(401);
      expect(response.body.error).toEqual({
        code: 'INVALID_TOKEN',
        message: 'Your session is invalid. Please log in again.',
        details: [],
      });
    };

    it.each(['not-a-jwt', 'a.b.c', 'eyJhbGciOiJIUzI1NiJ9..'])('a malformed token %j', (token) =>
      expectInvalid(token),
    );

    it('a token whose payload was changed after signing', async () => {
      const { token } = await registerAndLogin(app);
      const [header = '', payload = '', signature = ''] = token.split('.');
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());

      await expectInvalid(`${header}.${base64url({ ...claims, role: 'ADMIN' })}.${signature}`);
    });

    it('a token signed with a different secret', async () => {
      const { id } = await registerAndLogin(app);
      const forger = createTokenService({
        ...TEST_JWT,
        secret: 'a-different-secret-that-is-32-chars-long',
        clock,
      });

      await expectInvalid(await forger.sign({ userId: id, role: 'USER' }));
    });

    it('an unsigned token (alg "none")', async () => {
      const { id } = await registerAndLogin(app);
      const now = Math.floor(clock.now().getTime() / 1000);
      const unsigned = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({
        sub: id,
        role: 'ADMIN',
        iat: now,
        exp: now + 3600,
      })}.`;

      await expectInvalid(unsigned);
    });

    it('a correctly signed token without the expected claims', async () => {
      const now = Math.floor(clock.now().getTime() / 1000);
      const token = await new SignJWT({ role: 'SUPERUSER' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('not-a-uuid')
        .setIssuedAt(now)
        .setExpirationTime(now + 3600)
        .sign(new TextEncoder().encode(TEST_JWT.secret));

      await expectInvalid(token);
    });
  });

  it('accepts a token until its expiry time, then rejects it with 401 TOKEN_EXPIRED', async () => {
    const { token } = await registerAndLogin(app);

    clock.advanceSeconds(TEST_JWT.expiresInSeconds - 1);
    expect((await callWith(`Bearer ${token}`)).status).toBe(200);

    clock.advanceSeconds(1);
    const response = await callWith(`Bearer ${token}`);
    expect(response.status).toBe(401);
    expect(response.body.error).toEqual({
      code: 'TOKEN_EXPIRED',
      message: 'Your session has expired. Please log in again.',
      details: [],
    });
  });
});

describe('requireAdmin', () => {
  const callAdminRoute = (token?: string) => {
    const call = request(probe).get('/admin-only');
    return token === undefined ? call : call.set('Authorization', `Bearer ${token}`);
  };

  it('rejects a USER with 403 FORBIDDEN', async () => {
    const { token } = await registerAndLogin(app);

    const response = await callAdminRoute(token);

    expect(response.status).toBe(403);
    expect(response.body.error).toEqual({
      code: 'FORBIDDEN',
      message: 'Admin access required.',
      details: [],
    });
  });

  it('lets an ADMIN through', async () => {
    const { token } = await createAdminAndLogin(app, prisma);

    const response = await callAdminRoute(token);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });

  it('still answers a request without a token with 401, not 403', async () => {
    const response = await callAdminRoute();

    expect(response.status).toBe(401);
  });
});
