import { execFileSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { testDatabaseUrl } from './helpers/database.js';

/** Any fixed number. Advisory locks are per database, so this only ever meets other test runs. */
const TEST_RUN_LOCK = 4_802_917;

/**
 * Runs once before the integration tests. It locks the test database for the whole run, then
 * brings its schema up to date. Tests empty every table before each test, so two runs at once
 * would wipe each other's data mid-test; the lock makes the second run stop with a clear message.
 * The returned teardown closes the connection, which releases the lock (as would a crash).
 */
export default async function setup(): Promise<() => Promise<void>> {
  const url = testDatabaseUrl();
  // A session lock lasts as long as its connection: use exactly one, and never close it when idle.
  const lockHolder = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, max: 1, idleTimeoutMillis: 0 }),
  });
  const release = () => lockHolder.$disconnect();

  let locked: boolean;
  try {
    const [row] = await lockHolder.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_lock(${TEST_RUN_LOCK}) AS locked`;
    locked = row?.locked ?? false;
  } catch (error) {
    await release();
    throw new Error(
      `Could not reach the test database. Is PostgreSQL running (docker compose up -d)?`,
      { cause: error },
    );
  }
  if (!locked) {
    await release();
    throw new Error(
      `Another test run is using the test database (${new URL(url).pathname.slice(1)}). ` +
        `Wait for it to finish, or set TEST_DATABASE_URL to a different *_test database.`,
    );
  }

  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    });
  } catch (error) {
    await release();
    const output = error as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(
      `Could not migrate the test database.\n` +
        `${output.stdout?.toString() ?? ''}${output.stderr?.toString() ?? ''}`,
      { cause: error },
    );
  }
  return release;
}
