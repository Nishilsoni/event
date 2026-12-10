import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { createEvent, insertEvent } from '../helpers/events.js';
import { createAdminAndLogin, registerAndLogin } from '../helpers/users.js';

// The test clock stands at 2030-01-15T09:00:00Z.
const { app, prisma } = createTestContext();
const at = (iso: string) => new Date(iso);

let adminToken: string;
let userToken: string;
let eventId: string;

const remove = (id: string, token = adminToken) =>
  request(app).delete(`/api/events/${id}`).set('Authorization', `Bearer ${token}`);

const listedCodes = async (path: string) => {
  const response = await request(app).get(path).set('Authorization', `Bearer ${userToken}`);
  return (response.body.events as { code: string }[]).map((event) => event.code);
};

beforeEach(async () => {
  await resetDatabase(prisma);
  adminToken = (await createAdminAndLogin(app, prisma)).token;
  userToken = (await registerAndLogin(app)).token;
  eventId = (await createEvent(app, adminToken)).body.event.id;
});
afterAll(() => prisma.$disconnect());

describe('DELETE /api/events/:id', () => {
  it('answers 204 with no body and keeps the row, marked deleted at the current time', async () => {
    const response = await remove(eventId);

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    const stored = await prisma.event.findUnique({ where: { id: eventId } });
    expect(stored).toMatchObject({
      code: 'ROCK1',
      name: 'Rock Night',
      seatsAvailable: 200,
      deletedAt: at('2030-01-15T09:00:00.000Z'),
    });
  });

  it('removes the event from the list and from search', async () => {
    await createEvent(app, adminToken, { code: 'JAZZ1', name: 'Rock and Jazz' });

    await remove(eventId);

    expect(await listedCodes('/api/events')).toEqual(['JAZZ1']);
    expect(await listedCodes('/api/events/search?name=rock')).toEqual(['JAZZ1']);
  });

  it('keeps the code reserved, so a new event cannot take it', async () => {
    await remove(eventId);

    const response = await createEvent(app, adminToken, { code: 'ROCK1' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CODE_TAKEN');
  });

  it('deletes an event that has already started, keeping its history', async () => {
    const started = await insertEvent(prisma, {
      code: 'LIVE1',
      startsAt: at('2030-01-14T09:00:00Z'),
    });

    const response = await remove(started.id);

    expect(response.status).toBe(204);
    expect((await prisma.event.findUnique({ where: { id: started.id } }))?.deletedAt).toEqual(
      at('2030-01-15T09:00:00.000Z'),
    );
  });

  it.each([
    ['an unknown id', '7b0c6f3e-2f1a-4c55-9a51-6f1f1e0b9a10'],
    ['a malformed id', 'not-a-uuid'],
  ])('answers %s with 404', async (_label, id) => {
    const response = await remove(id);

    expect(response.status).toBe(404);
    expect(response.body.error).toEqual({
      code: 'EVENT_NOT_FOUND',
      message: 'Event not found.',
      details: [],
    });
  });

  it('answers an already deleted event with 404 and keeps the first deletion time', async () => {
    const deleted = await insertEvent(prisma, {
      code: 'GONE1',
      deletedAt: at('2030-01-10T00:00:00Z'),
    });

    const response = await remove(deleted.id);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('EVENT_NOT_FOUND');
    expect((await prisma.event.findUnique({ where: { id: deleted.id } }))?.deletedAt).toEqual(
      at('2030-01-10T00:00:00Z'),
    );
  });

  it('lets only one of two simultaneous deletes succeed', async () => {
    const statuses = (await Promise.all([remove(eventId), remove(eventId)])).map((r) => r.status);

    expect(statuses.sort()).toEqual([204, 404]);
  });

  it('refuses a USER with 403 and leaves the event alone', async () => {
    const response = await remove(eventId, userToken);

    expect(response.status).toBe(403);
    expect((await prisma.event.findUnique({ where: { id: eventId } }))?.deletedAt).toBeNull();
  });

  it('refuses a request without a token with 401', async () => {
    const response = await request(app).delete(`/api/events/${eventId}`);

    expect(response.status).toBe(401);
  });
});
