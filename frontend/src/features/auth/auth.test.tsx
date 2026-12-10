import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from '../../test/server';
import { adminAccount, fakeToken, renderApp, signInAs, userAccount } from '../../test/render';

const noEvents = http.get('/api/events', () => HttpResponse.json({ events: [] }));

afterEach(() => vi.useRealTimers());

describe('authentication', () => {
  it('logs in and lands on the events page', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json({ token: fakeToken(), user: userAccount }),
      ),
      noEvents,
    );
    const { router } = renderApp('/login');

    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/events');
  });

  it('shows the server message for wrong credentials', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json(
          {
            error: {
              code: 'INVALID_CREDENTIALS',
              message: 'Invalid email or password.',
              details: [],
            },
          },
          { status: 401 },
        ),
      ),
    );
    renderApp('/login');

    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.');
  });

  it('validates the register form before calling the server', async () => {
    renderApp('/register');

    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Enter your name')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
  });

  it('registers, then logs in with the same details', async () => {
    const register = vi.fn();
    server.use(
      http.post('/api/auth/register', async ({ request }) => {
        register(await request.json());
        return HttpResponse.json({ user: userAccount }, { status: 201 });
      }),
      http.post('/api/auth/login', () =>
        HttpResponse.json({ token: fakeToken(), user: userAccount }),
      ),
      noEvents,
    );
    renderApp('/register');

    await userEvent.type(screen.getByLabelText('Name'), 'Asha Rao');
    await userEvent.type(screen.getByLabelText('Email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(register).toHaveBeenCalledWith({
      name: 'Asha Rao',
      email: 'asha@example.com',
      password: 'correct-horse',
    });
  });

  it('sends visitors without a session to the login page', async () => {
    const { router } = renderApp('/bookings');

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('keeps users out of the admin page and hides its link', async () => {
    signInAs(userAccount);
    server.use(noEvents);
    const { router } = renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/events');
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('lets admins open the admin page', async () => {
    signInAs(adminAccount);
    server.use(noEvents);
    renderApp('/admin');

    expect(await screen.findByRole('heading', { name: 'Manage events' })).toBeInTheDocument();
  });

  it('logs the user out when the token expires while the page is open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signInAs(userAccount, Date.now() + 5_000);
    server.use(noEvents);
    renderApp('/events');
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(6_000));

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByText('Your session has expired. Please log in again.')).toBeInTheDocument();
  });

  it('logs the user out when the server rejects the token', async () => {
    signInAs(userAccount);
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json(
          { error: { code: 'TOKEN_EXPIRED', message: 'Your session has expired.', details: [] } },
          { status: 401 },
        ),
      ),
    );
    renderApp('/events');

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument(),
    );
  });
});
