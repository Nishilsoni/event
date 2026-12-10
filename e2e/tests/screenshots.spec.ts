import { expect, test } from '@playwright/test';
import { ADMIN, logIn } from './helpers.js';

/**
 * Writes docs/screenshots/*.png at desktop (1280) and mobile (360) widths.
 * Needs the seeded demo data: npm run db:seed in backend/.
 */
const DEMO_USER = { email: 'user@example.com', password: 'user-password' };
const out = (name: string) => `../docs/screenshots/${name}.png`;

for (const [label, viewport] of [
  ['desktop', { width: 1280, height: 900 }],
  ['mobile', { width: 360, height: 780 }],
] as const) {
  test(`screenshots (${label})`, async ({ page }) => {
    await page.setViewportSize(viewport);

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
    await page.screenshot({ path: out(`${label}-login`) });

    await logIn(page, DEMO_USER.email, DEMO_USER.password);
    await expect(page.getByText('Sold out').first()).toBeVisible();
    await page.screenshot({ path: out(`${label}-events`), fullPage: true });

    await page.getByRole('button', { name: 'Book Monsoon Jazz Night' }).click();
    await page.getByLabel('Tickets').fill('2');
    await page.screenshot({ path: out(`${label}-book-dialog`) });
    await page.getByRole('button', { name: 'Confirm booking' }).click();
    await page.getByRole('button', { name: 'Done' }).click();

    await page.goto('/bookings');
    await expect(page.getByRole('heading', { name: 'My bookings' })).toBeVisible();
    await page.screenshot({ path: out(`${label}-my-bookings`), fullPage: true });

    await page.getByRole('button', { name: 'Log out' }).click();
    await logIn(page, ADMIN.email, ADMIN.password);
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Manage events' })).toBeVisible();
    await page.screenshot({ path: out(`${label}-admin`), fullPage: true });
  });
}
