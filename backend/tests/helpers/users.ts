import type { Express } from 'express';
import request from 'supertest';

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
