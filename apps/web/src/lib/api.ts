// Typed fetch wrapper for the API. Two responsibilities:
//   1. Attach the access token (Authorization: Bearer <token>) to every request.
//   2. On 401, automatically try to refresh once, then retry the original request.
//      The refresh cookie is httpOnly so we send it via `credentials: 'include'`.
//
// All API errors are normalized to ApiError so callers handle them uniformly.

import type { AuthResponse, PublicUser } from '@shopping-app/shared';

// In-memory store for the access token. Deliberately NOT in localStorage —
// localStorage is readable by any script (XSS would steal the token). The
// access token only lives in this module's closure; on full page reload we
// re-acquire it via /auth/refresh which uses the httpOnly cookie.
let accessToken: string | null = null;

let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public payload: unknown,
  ) {
    super(`API error ${status}`);
  }
}

// In dev, /api is proxied by Vite to http://localhost:3001 (see vite.config.ts).
// In prod the static SPA is served from the same domain as the API behind the
// ALB, and "/api" is a path prefix. Either way, prefix paths with "/api".
const BASE = '/api';

type FetchOptions = RequestInit & { skipAuth?: boolean };

export async function api<T = unknown>(path: string, opts: FetchOptions = {}): Promise<T> {
  const res = await rawFetch(path, opts);

  // 401 -> try to refresh once. If refresh succeeds, retry the request once.
  // We coalesce concurrent refreshes so multiple simultaneous 401s don't all hit /auth/refresh.
  if (res.status === 401 && !opts.skipAuth && path !== '/auth/refresh') {
    const newToken = await tryRefresh();
    if (newToken) {
      return rawFetch(path, opts).then(parseResponse) as Promise<T>;
    }
  }

  return parseResponse<T>(res);
}

async function rawFetch(path: string, opts: FetchOptions): Promise<Response> {
  const headers = new Headers(opts.headers ?? {});
  if (!opts.skipAuth && accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (opts.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${BASE}${path}`, {
    ...opts,
    headers,
    credentials: 'include', // send cookies, including the httpOnly refresh token
  });
}

async function parseResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : undefined;
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

async function tryRefresh(): Promise<string | null> {
  // If a refresh is already in flight, wait on it instead of starting another.
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const data = await api<AuthResponse>('/auth/refresh', { method: 'POST', skipAuth: true });
      setAccessToken(data.accessToken);
      return data.accessToken;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

// ---- typed convenience methods ---------------------------------------------

export const authApi = {
  signup: (input: { email: string; password: string; name: string }) =>
    api<{ message: string }>('/auth/signup', { method: 'POST', body: JSON.stringify(input) }),

  login: (input: { email: string; password: string }) =>
    api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(input) }),

  logout: () => api<{ message: string }>('/auth/logout', { method: 'POST' }),

  me: () => api<{ user: PublicUser }>('/auth/me'),

  verifyEmail: (token: string) =>
    api<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  requestPasswordReset: (email: string) =>
    api<{ message: string }>('/auth/password/reset-request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, password: string) =>
    api<{ message: string }>('/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }),
};
