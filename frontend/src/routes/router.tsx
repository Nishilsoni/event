import { Navigate, type RouteObject } from 'react-router';
import { Layout } from '../components/Layout';
import { AdminPage } from '../features/admin/AdminPage';
import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { MyBookingsPage } from '../features/bookings/MyBookingsPage';
import { EventsPage } from '../features/events/EventsPage';
import { GuestOnly, RequireAdmin, RequireAuth } from './guards';

export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      {
        element: <GuestOnly />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { path: '/events', element: <EventsPage /> },
          { path: '/bookings', element: <MyBookingsPage /> },
          { element: <RequireAdmin />, children: [{ path: '/admin', element: <AdminPage /> }] },
        ],
      },
      { path: '*', element: <Navigate to="/events" replace /> },
    ],
  },
];
