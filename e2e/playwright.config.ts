import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against the development stack: the API on :4000 (development database, seeded admin)
 * and the Vite app on :5173. Both are started here unless already running.
 * Tests use unique codes and emails, so they can run again on the same database.
 */
const backendEnv = {
  PORT: '4000',
  DATABASE_URL:
    process.env.DATABASE_URL ?? 'postgresql://ticketing:ticketing@localhost:5433/ticketing',
  JWT_SECRET: process.env.JWT_SECRET ?? 'e2e-only-secret-that-is-at-least-32-characters',
};

export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'e2e', testMatch: /booking-flow\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'screenshots',
      testMatch: /screenshots\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npm run dev',
      cwd: '../backend',
      url: 'http://localhost:4000/api/health',
      env: backendEnv,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'npm run dev',
      cwd: '../frontend',
      url: 'http://localhost:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
