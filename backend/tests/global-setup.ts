import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from './helpers/database.js';

/** Brings the test database schema up to date once, before any integration test file runs. */
export default function setup(): void {
  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
      stdio: 'pipe',
    });
  } catch (error) {
    const output = error as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(
      `Could not migrate the test database. Is PostgreSQL running (docker compose up -d)?\n` +
        `${output.stdout?.toString() ?? ''}${output.stderr?.toString() ?? ''}`,
      { cause: error },
    );
  }
}
