// React context for auth state. Wraps the whole app.
//
// Bootstrap flow on page load:
//   1. AuthProvider mounts -> calls /auth/refresh (uses httpOnly cookie).
//   2. If refresh succeeds -> we have an access token + we know who the user is.
//   3. If refresh fails -> user is anonymous. Many pages still render fine.
//
// Auto-refresh while running:
//   The api() wrapper retries on 401. We don't need a timer here.
//
// On logout: clear the access token in memory + tell the server to revoke the
// refresh token, so the cookie is no longer valid.
import type { PublicUser } from '@shopping-app/shared';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { authApi, setAccessToken } from '../lib/api';
import { cartApi } from '../lib/cart';

interface AuthState {
  user: PublicUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me.user);
    } catch {
      setUser(null);
    }
  }, []);

  // On mount: try to refresh the access token via the cookie. If it works,
  // we'll have an access token in memory; then /auth/me tells us who we are.
  useEffect(() => {
    void (async () => {
      try {
        // Accessing /auth/me with no access token triggers the api() wrapper's
        // refresh logic — one round-trip handles the whole bootstrap.
        await refresh();
      } finally {
        setLoading(false);
      }
    })();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    setAccessToken(res.accessToken);
    setUser(res.user);
    // Fold any guest cart into the user's cart. Best-effort — login still
    // succeeds even if merge fails (worst case: user's old cart wasn't merged).
    try {
      await cartApi.merge();
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth() called outside <AuthProvider>');
  return ctx;
}
