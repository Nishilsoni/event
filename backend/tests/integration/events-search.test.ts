import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext } from '../helpers/context.js';
import { resetDatabase } from '../helpers/database.js';
import { insertEvent } from '../helpers/events.js';
import { registerAndLogin } from '../helpers/users.js';

// The test clock stands at 2030-01-15T09:00:00Z.
const { app, prisma } = createTestContext();
const at = (iso: string) => new Date(iso);

let userToken: string;

const search = (query: string) =>
  request(app).get(`/api/events/search?${query}`).set('Authorization', `Bearer ${userToken}`);

/** The codes found, in order; fails the test unless the search succeeded. */
const found = async (query: string) => {
  const response = await search(query);
  expect(response.status).toBe(200);
  return (response.body.events as { code: string }[]).map((event) => event.code);
};

beforeEach(async () => {
  await resetDatabase(prisma);
  userToken = (await registerAndLogin(app)).token;
  // prettier-ignore
  const rows = [
    { code: 'ROCK', name: 'Rock Night', venue: 'Arena Mumbai', category: 'CONCERT', startsAt: at('2030-02-01T18:00:00Z'), ticketPrice: '1500.00' },
    { code: 'JAZZ', name: 'Jazz Evening', venue: 'Blue Frog Mumbai', category: 'CONCERT', startsAt: at('2030-02-10T18:00:00Z'), ticketPrice: '800.00' },
    { code: 'HAMLET', name: 'Hamlet', venue: 'Prithvi Theatre', category: 'THEATRE', startsAt: at('2030-02-20T14:00:00Z'), ticketPrice: '0.00' },
    { code: 'TECH', name: 'Tech Summit', venue: 'Expo Centre Bengaluru', category: 'CONFERENCE', startsAt: at('2030-03-05T04:00:00Z'), ticketPrice: '4999.99' },
    { code: 'CRICKET', name: 'Cricket Final', venue: 'Wankhede Stadium', category: 'SPORTS', startsAt: at('2030-04-01T09:00:00Z'), ticketPrice: '250.00' },
    // These match many filters but must never be found: one has started, one is deleted.
    { code: 'ROCKPAST', name: 'Rock Classics', venue: 'Arena Mumbai', category: 'CONCERT', startsAt: at('2030-01-01T18:00:00Z'), ticketPrice: '900.00' },
    { code: 'ROCKGONE', name: 'Rock Revival', venue: 'Arena Mumbai', category: 'CONCERT', startsAt: at('2030-02-05T18:00:00Z'), ticketPrice: '900.00', deletedAt: at('2030-01-10T00:00:00Z') },
  ] as const;
  for (const row of rows) await insertEvent(prisma, row);
});
afterAll(() => prisma.$disconnect());

describe('GET /api/events/search filters', () => {
  it('without filters returns every upcoming event, soonest first', async () => {
    expect(await found('')).toEqual(['ROCK', 'JAZZ', 'HAMLET', 'TECH', 'CRICKET']);
  });

  it('matches part of the name, ignoring case', async () => {
    expect(await found('name=rOcK')).toEqual(['ROCK']);
  });

  it('matches part of the venue, ignoring case', async () => {
    expect(await found('venue=mumbai')).toEqual(['ROCK', 'JAZZ']);
  });

  it('matches a category exactly', async () => {
    expect(await found('category=CONFERENCE')).toEqual(['TECH']);
  });

  it('includes events starting exactly at "from"', async () => {
    expect(await found('from=2030-02-20T14:00:00Z')).toEqual(['HAMLET', 'TECH', 'CRICKET']);
  });

  it('includes events starting exactly at "to"', async () => {
    expect(await found('to=2030-02-10T18:00:00Z')).toEqual(['ROCK', 'JAZZ']);
  });

  it('understands time zone offsets in the date range', async () => {
    // 19:30 at +05:30 is 14:00 UTC, when HAMLET starts.
    expect(await found(`from=${encodeURIComponent('2030-02-20T19:30:00+05:30')}`)).toEqual([
      'HAMLET',
      'TECH',
      'CRICKET',
    ]);
  });

  it('includes prices equal to minPrice', async () => {
    expect(await found('minPrice=800')).toEqual(['ROCK', 'JAZZ', 'TECH']);
  });

  it('includes prices equal to maxPrice', async () => {
    expect(await found('maxPrice=800')).toEqual(['JAZZ', 'HAMLET', 'CRICKET']);
  });

  it('compares prices exactly to the paisa', async () => {
    expect(await found('minPrice=4999.99&maxPrice=4999.99')).toEqual(['TECH']);
    expect(await found('minPrice=4999.98&maxPrice=4999.98')).toEqual([]);
  });

  it('finds free events', async () => {
    expect(await found('maxPrice=0')).toEqual(['HAMLET']);
  });

  it('combines filters with AND', async () => {
    expect(await found('category=CONCERT&venue=mumbai&maxPrice=1000')).toEqual(['JAZZ']);
    expect(
      await found('from=2030-02-01T18:00:00Z&to=2030-02-20T14:00:00Z&minPrice=1&name=e'),
    ).toEqual(['JAZZ']);
  });

  it('returns an empty list when nothing matches', async () => {
    const response = await search('name=opera');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ events: [] });
  });

  it('never returns started or deleted events, even when they match', async () => {
    expect(await found('venue=arena')).toEqual(['ROCK']);
  });

  it('treats % and _ in the search text as plain characters', async () => {
    await insertEvent(prisma, { code: 'PCT', name: '100% Comedy' });
    await insertEvent(prisma, { code: 'UNDER', name: 'Stand_up Special' });
    await insertEvent(prisma, { code: 'SPACE', name: 'Stand up Comedy' });

    expect(await found(`name=${encodeURIComponent('%')}`)).toEqual(['PCT']);
    expect(await found('name=d_u')).toEqual(['UNDER']);
  });

  it('requires a token', async () => {
    const response = await request(app).get('/api/events/search?name=rock');

    expect(response.status).toBe(401);
  });
});

describe('GET /api/events/search validation', () => {
  const expectRejected = async (query: string, detail: { field: string; message?: string }) => {
    const response = await search(query);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toContainEqual({
      field: detail.field,
      message: detail.message ?? expect.any(String),
    });
  };

  it('rejects a date range that ends before it starts', () =>
    expectRejected('from=2030-03-01T00:00:00Z&to=2030-02-01T00:00:00Z', {
      field: 'to',
      message: 'must not be before from',
    }));

  it('rejects a price range whose maximum is below its minimum', () =>
    expectRejected('minPrice=1000&maxPrice=999.99', {
      field: 'maxPrice',
      message: 'must not be less than minPrice',
    }));

  it('accepts a range whose ends are equal', async () => {
    expect(await found('from=2030-02-20T14:00:00Z&to=2030-02-20T14:00:00Z')).toEqual(['HAMLET']);
  });

  it('rejects an unknown parameter', () =>
    expectRejected('city=Mumbai', { field: 'city', message: 'is not allowed' }));

  it('rejects a parameter given twice', () =>
    expectRejected('name=rock&name=jazz', { field: 'name' }));

  it.each([
    ['an unknown category', 'category=PARTY', 'category'],
    ['a date that is not a date', 'from=yesterday', 'from'],
    ['a date without a time zone', 'to=2030-02-01T10:00:00', 'to'],
    ['a price that is not a number', 'minPrice=cheap', 'minPrice'],
    ['a negative price', 'minPrice=-5', 'minPrice'],
    ['a price with three decimals', 'maxPrice=10.555', 'maxPrice'],
  ])('rejects %s', (_label, query, field) => expectRejected(query, { field }));

  it('ignores blank parameters, as a cleared search form sends them', async () => {
    expect(await found('name=&venue=%20&category=&from=&to=&minPrice=&maxPrice=')).toEqual([
      'ROCK',
      'JAZZ',
      'HAMLET',
      'TECH',
      'CRICKET',
    ]);
  });
});
