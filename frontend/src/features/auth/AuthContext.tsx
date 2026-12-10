import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { setUnauthorizedListener } from '../../api/client';
import type { User } from '../../api/types';

const STORAGE_KEY = 'stubs.session';
const MAX_TIMEOUT = 2_147_483_647;

interface Session {
  token: string;
  user: User;
  /** Milliseconds since the epoch, from the token's exp claim. */
  expiresAt: number;
}

interface AuthValue {
  session: Session | null;
  /** Why the user was logged out without asking, e.g. an expired session. */
  notice: string | null;
  signIn: (token: string, user: User) => void;
  signOut: (notice?: string) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Reads exp from the JWT payload. The server still verifies the token on every call. */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const { exp } = JSON.parse(json) as { exp?: unknown };
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

function loadSession(): Session | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored) as Session;
    return session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export const SESSION_EXPIRED = 'Your session has expired. Please log in again.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(loadSession);
  const [notice, setNotice] = useState<string | null>(null);

  const signOut = useCallback(
    (message?: string) => {
      localStorage.removeItem(STORAGE_KEY);
      setSession(null);
      setNotice(message ?? null);
      queryClient.clear();
    },
    [queryClient],
  );

  const signIn = useCallback((token: string, user: User) => {
    const expiresAt = tokenExpiry(token) ?? Date.now() + 3_600_000;
    const next = { token, user, expiresAt };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSession(next);
    setNotice(null);
  }, []);

  // Log out at the moment the token expires, even if the page is just sitting open.
  useEffect(() => {
    if (!session) return;
    const timer = setTimeout(
      () => signOut(SESSION_EXPIRED),
      Math.min(Math.max(session.expiresAt - Date.now(), 0), MAX_TIMEOUT),
    );
    return () => clearTimeout(timer);
  }, [session, signOut]);

  // The server is the authority: any 401 on an authenticated call ends the session.
  useEffect(() => {
    setUnauthorizedListener(() => signOut(SESSION_EXPIRED));
    return () => setUnauthorizedListener(undefined);
  }, [signOut]);

  const value = useMemo(
    () => ({ session, notice, signIn, signOut }),
    [session, notice, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** The token of the signed-in user; pages behind <RequireAuth> always have one. */
export function useToken(): string | null {
  return useAuth().session?.token ?? null;
}
