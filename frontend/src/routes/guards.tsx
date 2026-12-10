import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';

/** Sends visitors without a session to the login page, remembering where they were going. */
export function RequireAuth() {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Admin pages: users without the role go back to the events list. */
export function RequireAdmin() {
  const { session } = useAuth();
  if (session?.user.role !== 'ADMIN') return <Navigate to="/events" replace />;
  return <Outlet />;
}

/** Login and register are pointless when already signed in. */
export function GuestOnly() {
  const { session } = useAuth();
  if (session) return <Navigate to="/events" replace />;
  return <Outlet />;
}
