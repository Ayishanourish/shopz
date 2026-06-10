// Lightweight CSRF defense: verify the Origin / Referer header on
// state-changing endpoints that rely on cookie auth.
//
// Why this and not full CSRF tokens?
//   Modern browsers always send Origin on cross-site fetches that change state.
//   Combined with sameSite=Lax cookies + a strict allowlist, this gives
//   essentially the same protection as a CSRF token without the complexity.
//   The HUGE caveat: any non-cookie-auth endpoint (Bearer-token endpoints) is
//   already CSRF-safe because attackers can't read the token cross-origin.
//
// We attach this to /auth/refresh, /auth/logout, /cart/merge — every endpoint
// that mutates state via the refresh-token cookie or session cookies.
import type { preHandlerHookHandler } from 'fastify';

import { env } from '../env.js';

const allowed = new Set(env.CORS_ORIGINS);

export const requireSafeOrigin: preHandlerHookHandler = async (req, reply) => {
  // GET / HEAD / OPTIONS are "safe" methods — they don't mutate state.
  // We only enforce origin on the dangerous verbs.
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return;

  const origin = req.headers.origin;
  const referer = req.headers.referer;

  // If the request has neither header (rare in browsers but possible from
  // CLIs/curl), reject. Internal callers should use Bearer auth, not cookies.
  if (!origin && !referer) {
    return reply.code(403).send({ error: 'Origin required' });
  }

  // Prefer Origin (cleaner, no path noise). Fall back to Referer's origin.
  const sourceOrigin = origin ?? new URL(referer!).origin;
  if (!allowed.has(sourceOrigin)) {
    req.log.warn({ origin: sourceOrigin }, 'origin check failed');
    return reply.code(403).send({ error: 'Forbidden origin' });
  }
};
