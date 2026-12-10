import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../../src/modules/auth/admin.seed.js';
import { createBcryptHasher } from '../../src/modules/auth/password.js';
import { createUserRepository } from '../../src/modules/auth/user.repository.js';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';

const { app, prisma } = createTestContext();

const admin = { name: 'Ada Admin', email: 'admin@example.com', password: 'admin-password' };
const seed = (input = admin) =>
  seedAdmin({ users: createUserRepository(prisma), hasher: createBcryptHasher(4) }, input);
const login = (password: string) =>
  request(app).post('/api/auth/login').send({ email: admin.email, password });

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe('seedAdmin', () => {
  it('creates an ADMIN with a hashed password who can log in', async () => {
    await seed();

    const stored = await prisma.user.findUnique({ where: { email: admin.email } });
    expect(stored).toMatchObject({
      name: 'Ada Admin',
      role: 'ADMIN',
      passwordHash: expect.stringMatching(/^\$2[aby]\$/),
    });
    const response = await login(admin.password);
    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe('ADMIN');
  });

  it('can run again: one account remains and the new password applies', async () => {
    await seed();
    await seed({ ...admin, password: 'new-admin-password' });

    expect(await prisma.user.count()).toBe(1);
    expect((await login('new-admin-password')).status).toBe(200);
    expect((await login(admin.password)).status).toBe(401);
  });

  it('makes an existing account with that email the admin and replaces its password', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Early Bird', email: admin.email, password: 'registered-first' });

    await seed();

    const stored = await prisma.user.findUnique({ where: { email: admin.email } });
    expect(stored).toMatchObject({ name: 'Ada Admin', role: 'ADMIN' });
    expect((await login('registered-first')).status).toBe(401);
    expect((await login(admin.password)).status).toBe(200);
  });
});
