// Auth middleware (Fastify preHandler hook) + the type augmentation that lets
// us attach `request.user` after a successful auth check.
//
// Usage in a route file:
//
//   app.get('/protected', { preHandler: requireAuth }, async (req) => {
//     return { id: req.user.id };  // type-safe: req.user exists here
//   });
//
//   app.get('/admin-only', { preHandler: [requireAuth, requireRole('ADMIN')] }, ...);
import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';

import { verifyAccessToken } from './tokens.js';

// Augment the Fastify request type so `request.user` is typed everywhere.
declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      role: 'CUSTOMER' | 'ADMIN';
    };
  }
}

/** Reject the request if there's no valid Bearer token. Sets request.user on success. */
export const requireAuth: preHandlerHookHandler = async (req, reply) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  const token = auth.slice('Bearer '.length).trim();
  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, email: payload.email, role: payload.role };
  } catch {
    // Don't reveal whether the token was malformed vs expired — both are 401.
    return reply.code(401).send({ error: 'Unauthorized' });
  }
};

/** Allow optional auth — set request.user if a valid token is present, otherwise continue. */
export const optionalAuth: preHandlerHookHandler = async (req) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return;
  try {
    const payload = verifyAccessToken(auth.slice('Bearer '.length).trim());
    req.user = { id: payload.sub, email: payload.email, role: payload.role };
  } catch {
    // Bad token? Treat as anonymous. Don't 401 — endpoint may legitimately serve guests.
  }
};

/** Restrict an authed route to a specific role. Use AFTER requireAuth. */
export function requireRole(role: 'ADMIN' | 'CUSTOMER'): preHandlerHookHandler {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) return reply.code(401).send({ error: 'Unauthorized' });
    if (req.user.role !== role) return reply.code(403).send({ error: 'Forbidden' });
  };
}
