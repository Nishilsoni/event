import bcrypt from 'bcrypt';
import type { Express } from 'express';
import request from 'supertest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';

export const asha = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse' };

/** Registers and logs in through the real API, returning the user's id and token. */
export async function registerAndLogin(
  app: Express,
  user: { name: string; email: string; password: string } = asha,
): Promise<{ id: string; token: string }> {
  const registered = await request(app).post('/api/auth/register').send(user);
  const loggedIn = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: user.password });
  return { id: registered.body.user.id, token: loggedIn.body.token };
}

/** Logs in again, e.g. after the test clock moved past the old token's expiry. */
export async function login(app: Express, user: { email: string; password: string } = asha) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password: user.password });
  return response.body.token as string;
}

export const admin = { name: 'Ada Admin', email: 'admin@example.com', password: 'admin-password' };

/** Inserts an ADMIN directly (registration can never create one), then logs in through the API. */
export async function createAdminAndLogin(
  app: Express,
  prisma: PrismaClient,
): Promise<{ id: string; token: string }> {
  const { id } = await prisma.user.create({
    data: {
      name: admin.name,
      email: admin.email,
      passwordHash: await bcrypt.hash(admin.password, 4),
      role: 'ADMIN',
    },
  });
  const loggedIn = await request(app)
    .post('/api/auth/login')
    .send({ email: admin.email, password: admin.password });
  return { id, token: loggedIn.body.token };
}
