import { expect, test } from '@playwright/test';
import { ADMIN, daysAhead, logIn, logOut } from './helpers.js';

test('admin creates an event; a user registers, books and cancels; admin deletes it', async ({
  page,
}) => {
  const run = Date.now().toString(36).toUpperCase();
  const code = `E2E-${run}`.slice(0, 20);
  const name = `Playwright Gala ${run}`;
  const email = `e2e-${run.toLowerCase()}@example.com`;

  // Admin creates the event.
  await logIn(page, ADMIN.email, ADMIN.password);
  await page.getByRole('link', { name: 'Admin' }).click();
  await page.getByRole('button', { name: 'Add event' }).click();
  const form = page.getByRole('dialog', { name: 'Add event' });
  await form.getByLabel('Code').fill(code);
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Venue').fill('Test Arena, Mumbai');
  await form.getByLabel('Category').selectOption('THEATRE');
  await form.getByLabel('Starts at').fill(daysAhead(9));
  await form.getByLabel('Ticket price (₹)').fill('250.50');
  await form.getByLabel('Seats').fill('20');
  await form.getByRole('button', { name: 'Create event' }).click();
  await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
  await logOut(page);

  // A new user registers and finds it.
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Name').fill('Playwright User');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('playwright-pass');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  await page.getByLabel('Name').fill(run);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(new RegExp(`name=${run}`));
  const card = page.getByRole('article', { name });
  await expect(card.getByText('20 seats left')).toBeVisible();

  // Books 3 tickets.
  await card.getByRole('button', { name: `Book ${name}` }).click();
  const dialog = page.getByRole('dialog', { name: `Book ${name}` });
  await dialog.getByLabel('Tickets').fill('3');
  await expect(dialog.getByText('₹751.50')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(page.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(card.getByText('17 seats left')).toBeVisible();

  // Cancels it from My bookings.
  await page.getByRole('link', { name: 'My bookings' }).click();
  const booking = page.getByRole('article', { name });
  await expect(booking.getByText('Confirmed')).toBeVisible();
  await booking.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('button', { name: 'Yes, cancel it' }).click();
  await expect(booking.getByText('Cancelled')).toBeVisible();
  await expect(booking.getByRole('button', { name: 'Cancel booking' })).toHaveCount(0);

  // The seats are back.
  await page.getByRole('link', { name: 'Events' }).click();
  await page.getByLabel('Name').fill(run);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('article', { name }).getByText('20 seats left')).toBeVisible();
  await logOut(page);

  // The admin deletes the event (a soft delete), which also keeps the demo listing tidy.
  await logIn(page, ADMIN.email, ADMIN.password);
  await page.getByRole('link', { name: 'Admin' }).click();
  await page.getByRole('button', { name: `Delete ${name}` }).click();
  await expect(page.getByText('All confirmed bookings for it will be cancelled.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete and cancel bookings' }).click();
  await expect(page.getByRole('row', { name: new RegExp(name) })).toHaveCount(0);
});
