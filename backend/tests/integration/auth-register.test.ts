import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '../helpers/database.js';
import { createTestContext } from '../helpers/context.js';

const { app, prisma } = createTestContext();

const asha = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse' };

describe('POST /api/auth/register', () => {
  beforeEach(() => resetDatabase(prisma));
  afterAll(() => prisma.$disconnect());

  it('creates a USER and returns it with no password or hash', async () => {
    const response = await request(app).post('/api/auth/register').send(asha);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: 'Asha Rao',
        email: 'asha@example.com',
        role: 'USER',
        createdAt: expect.any(String),
      },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/password|correct-horse/i);
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await request(app).post('/api/auth/register').send(asha);

    const stored = await prisma.user.findUnique({ where: { email: 'asha@example.com' } });
    expect(stored).toMatchObject({ passwordHash: expect.stringMatching(/^\$2[aby]\$/) });
    expect(await bcrypt.compare('correct-horse', stored?.passwordHash ?? '')).toBe(true);
  });
});
