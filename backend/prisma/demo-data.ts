import type { EventCategory, PrismaClient } from '../src/generated/prisma/client.js';
import type { PasswordHasher } from '../src/modules/auth/password.js';

/** A demo login for trying the app. Not a secret: it only exists in seeded local databases. */
export const DEMO_USER = { name: 'Asha Rao', email: 'user@example.com', password: 'user-password' };

interface DemoEvent {
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  /** Days from the time of seeding; the time of day is 19:30 India time. */
  inDays: number;
  ticketPrice: string;
  seatsAvailable: number;
}

const EVENTS: DemoEvent[] = [
  {
    code: 'JAZZ-MUM',
    name: 'Monsoon Jazz Night',
    venue: 'NCPA, Mumbai',
    category: 'CONCERT',
    inDays: 3,
    ticketPrice: '1499.00',
    seatsAvailable: 120,
  },
  {
    code: 'SOLDOUT-ARJ',
    name: 'Arijit Live: Unplugged',
    venue: 'Jio World Garden, Mumbai',
    category: 'CONCERT',
    inDays: 6,
    ticketPrice: '3999.00',
    seatsAvailable: 0,
  },
  {
    code: 'DEVCONF-BLR',
    name: 'DevConf Bengaluru 2026',
    venue: 'KTPO, Bengaluru',
    category: 'CONFERENCE',
    inDays: 10,
    ticketPrice: '2500.00',
    seatsAvailable: 400,
  },
  {
    code: 'IPL-FINAL',
    name: 'T20 League Final',
    venue: 'Narendra Modi Stadium, Ahmedabad',
    category: 'SPORTS',
    inDays: 14,
    ticketPrice: '1200.50',
    seatsAvailable: 3,
  },
  {
    code: 'HAMLET-DEL',
    name: 'Hamlet in Hindustani',
    venue: 'Kamani Auditorium, New Delhi',
    category: 'THEATRE',
    inDays: 8,
    ticketPrice: '799.00',
    seatsAvailable: 60,
  },
  {
    code: 'FOOD-PUN',
    name: 'Pune Street Food Festival',
    venue: 'Koregaon Park, Pune',
    category: 'OTHER',
    inDays: 20,
    ticketPrice: '0.00',
    seatsAvailable: 1000,
  },
  {
    code: 'AI-SUMMIT',
    name: 'Applied AI Summit',
    venue: 'HICC, Hyderabad',
    category: 'CONFERENCE',
    inDays: 30,
    ticketPrice: '4999.99',
    seatsAvailable: 250,
  },
  {
    code: 'KABADDI-CHN',
    name: 'Pro Kabaddi: Chennai vs Pune',
    venue: 'Jawaharlal Nehru Indoor Stadium, Chennai',
    category: 'SPORTS',
    inDays: 5,
    ticketPrice: '450.00',
    seatsAvailable: 9,
  },
];

function at1930Ist(now: Date, inDays: number): Date {
  const date = new Date(now.getTime() + inDays * 86_400_000);
  // 19:30 IST is 14:00 UTC.
  date.setUTCHours(14, 0, 0, 0);
  return date;
}

/**
 * Upserts the demo user and events. Re-running resets the demo events (dates, seats, prices,
 * and restores them if deleted) and clears the demo user's bookings, so the demo always starts
 * from the same state.
 */
export async function seedDemoData(prisma: PrismaClient, hasher: PasswordHasher, now = new Date()) {
  const existing = await prisma.user.findUnique({ where: { email: DEMO_USER.email } });
  if (existing) {
    // A fresh demo: the demo user starts without bookings.
    await prisma.booking.deleteMany({ where: { userId: existing.id } });
  } else {
    await prisma.user.create({
      data: {
        name: DEMO_USER.name,
        email: DEMO_USER.email,
        passwordHash: await hasher.hash(DEMO_USER.password),
      },
    });
  }
  for (const { inDays, ...event } of EVENTS) {
    const data = { ...event, startsAt: at1930Ist(now, inDays), deletedAt: null };
    await prisma.event.upsert({ where: { code: event.code }, create: data, update: data });
  }
  return { user: DEMO_USER.email, events: EVENTS.length };
}
