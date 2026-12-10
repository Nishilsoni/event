import { apiRequest } from './client';
import type { Booking, Event, EventFilters, EventInput, User } from './types';

type Token = string | null;

export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    apiRequest<{ user: User }>('/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    apiRequest<{ token: string; user: User }>('/auth/login', { method: 'POST', body }),
};

/** Drops blank values: the API ignores them anyway, and the URL stays tidy. */
function toQuery(filters: EventFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === 'string' && value.trim() !== '') params.set(key, value.trim());
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export const eventsApi = {
  list: (token: Token, filters: EventFilters = {}) => {
    const query = toQuery(filters);
    return apiRequest<{ events: Event[] }>(query ? `/events/search${query}` : '/events', { token });
  },
  create: (token: Token, body: EventInput) =>
    apiRequest<{ event: Event }>('/events', { method: 'POST', body, token }),
  update: (token: Token, id: string, body: Omit<EventInput, 'seatsAvailable'>) =>
    apiRequest<{ event: Event }>(`/events/${id}`, { method: 'PUT', body, token }),
  remove: (token: Token, id: string) =>
    apiRequest<undefined>(`/events/${id}`, { method: 'DELETE', token }),
  addSeats: (token: Token, id: string, seats: number) =>
    apiRequest<{ event: Event }>(`/events/${id}/add-seats`, {
      method: 'POST',
      body: { seats },
      token,
    }),
  book: (token: Token, id: string, tickets: number) =>
    apiRequest<{ booking: Booking }>(`/events/${id}/book`, {
      method: 'POST',
      body: { tickets },
      token,
    }),
};

export const bookingsApi = {
  mine: (token: Token) => apiRequest<{ bookings: Booking[] }>('/bookings/me', { token }),
  cancel: (token: Token, id: string) =>
    apiRequest<{ booking: Booking }>(`/bookings/${id}/cancel`, { method: 'POST', token }),
};
