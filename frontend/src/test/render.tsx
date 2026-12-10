import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { Event, User } from '../api/types';
import { AuthProvider } from '../features/auth/AuthContext';
import { routes } from '../routes/router';

export const userAccount: User = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'USER',
  createdAt: '2030-01-01T00:00:00.000Z',
};
export const adminAccount: User = {
  ...userAccount,
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Ada Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
};

/** An unsigned JWT-shaped token: the client only reads exp, the server is mocked. */
export function fakeToken(expiresAt: number = Date.now() + 3_600_000): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  return `${encode({ alg: 'HS256' })}.${encode({ exp: Math.floor(expiresAt / 1000) })}.sig`;
}

export function signInAs(user: User, expiresAt?: number): string {
  const token = fakeToken(expiresAt);
  const exp = expiresAt ?? Date.now() + 3_600_000;
  localStorage.setItem(
    'stubs.session',
    JSON.stringify({ token, user, expiresAt: Math.floor(exp / 1000) * 1000 }),
  );
  return token;
}

export function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    code: 'ROCK1',
    name: 'Rock Night',
    venue: 'Arena Mumbai',
    category: 'CONCERT',
    startsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    ticketPrice: '499.99',
    seatsAvailable: 50,
    createdAt: '2030-01-01T00:00:00.000Z',
    updatedAt: '2030-01-01T00:00:00.000Z',
    ...overrides,
  };
}

/** The whole app at a URL, with a fresh cache and no retries. */
export function renderApp(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { ...result, router };
}
