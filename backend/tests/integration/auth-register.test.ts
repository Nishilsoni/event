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

describe('POST /api/auth/register validation', () => {
  beforeEach(() => resetDatabase(prisma));

  const register = (body?: object) => request(app).post('/api/auth/register').send(body);

  it.each([
    ['an invalid email', { ...asha, email: 'not-an-email' }, 'email'],
    ['a password under 8 characters', { ...asha, password: 'seven77' }, 'password'],
    // bcrypt ignores everything after 72 bytes; 37 "é" are 37 characters but 74 bytes.
    ['a password over 72 bytes', { ...asha, password: 'é'.repeat(37) }, 'password'],
    ['a blank name', { ...asha, name: '   ' }, 'name'],
    ['a role field', { ...asha, role: 'ADMIN' }, 'role'],
    ['an email that is not a string', { ...asha, email: 42 }, 'email'],
    ['a password that is not a string', { ...asha, password: 12345678 }, 'password'],
  ])('rejects %s with 400 and stores nothing', async (_label, body, field) => {
    const response = await register(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toContainEqual({ field, message: expect.any(String) });
    expect(await prisma.user.count()).toBe(0);
  });

  it('names every missing field', async () => {
    const response = await register({});

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'name', message: 'is required' },
        { field: 'email', message: 'is required' },
        { field: 'password', message: 'is required' },
      ]),
    );
  });

  it('rejects a request with no JSON body', async () => {
    const response = await register();

    expect(response.status).toBe(400);
    expect(response.body.error.details).toEqual([
      { field: 'body', message: 'must be a JSON object' },
    ]);
  });

  it('accepts a password of exactly 8 characters', async () => {
    const response = await register({ ...asha, password: 'eight888' });

    expect(response.status).toBe(201);
  });

  it('trims the name and trims and lower-cases the email', async () => {
    const response = await register({
      ...asha,
      name: '  Asha Rao  ',
      email: '  Asha@Example.COM ',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com' });
  });
});

describe('POST /api/auth/register with an email already in use', () => {
  beforeEach(() => resetDatabase(prisma));

  const register = (body: object) => request(app).post('/api/auth/register').send(body);

  it.each(['asha@example.com', 'ASHA@Example.com', '  Asha@EXAMPLE.COM '])(
    'rejects %j with 409 and keeps one account',
    async (email) => {
      await register(asha);

      const response = await register({ ...asha, name: 'Someone Else', email });

      expect(response.status).toBe(409);
      expect(response.body.error).toEqual({
        code: 'EMAIL_TAKEN',
        message: 'An account with this email already exists.',
        details: [],
      });
      expect(await prisma.user.count()).toBe(1);
    },
  );

  it('lets exactly one of two simultaneous registrations succeed', async () => {
    const responses = await Promise.all([register(asha), register(asha)]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.user.count()).toBe(1);
  });
});
