// All auth-related HTTP endpoints.
//
// Cookie strategy for refresh tokens:
//   - Name: 'refresh_token'
//   - httpOnly: true     -> JS in the browser can't read it (mitigates XSS exfil)
//   - secure: true       -> only sent over HTTPS in prod (skipped in dev for http://localhost)
//   - sameSite: 'lax'    -> blocks most CSRF; permits top-level navigations (so links from email work)
//   - path: '/auth'      -> only sent to auth routes; trims accidental exposure
//   - maxAge: REFRESH_TOKEN_TTL_SECONDS
//
// Anti-enumeration: signup and request-password-reset NEVER reveal whether an
// email exists. Both return 200 + a generic message. Otherwise an attacker can
// build a list of who has accounts.
import {
  LoginSchema,
  RequestPasswordResetSchema,
  ResetPasswordSchema,
  SignupSchema,
  VerifyEmailSchema,
  type PublicUser,
} from '@shopping-app/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';

import { sendPasswordResetEmail, sendVerifyEmail } from '../auth/email.js';
import { requireAuth } from '../auth/middleware.js';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import {
  consumeEmailVerifyToken,
  consumePasswordResetToken,
  consumeRefreshToken,
  revokeAllRefreshTokens,
  storeEmailVerifyToken,
  storePasswordResetToken,
  storeRefreshToken,
} from '../auth/store.js';
import {
  generateOneTimeToken,
  generateRefreshToken,
  hashToken,
  signAccessToken,
} from '../auth/tokens.js';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { requireSafeOrigin } from '../observability/originCheck.js';

const REFRESH_COOKIE = 'refresh_token';

function publicUser(u: {
  id: string;
  email: string;
  name: string;
  role: 'CUSTOMER' | 'ADMIN';
  emailVerifiedAt: Date | null;
}): PublicUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    emailVerifiedAt: u.emailVerifiedAt ? u.emailVerifiedAt.toISOString() : null,
  };
}

export async function authRoutes(app: FastifyInstance) {
  // Origin-check every state-changing endpoint in this plugin. The check is
  // a no-op for GETs and only matters for cross-site POSTs against our cookie.
  // Bearer-token endpoints get incidental protection — we keep the hook here
  // for defense in depth.
  app.addHook('preHandler', requireSafeOrigin);

  // -------------------------------------------------------------------------
  // POST /auth/signup
  // -------------------------------------------------------------------------
  app.post('/auth/signup', async (req, reply) => {
    const parsed = SignupSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid input', details: parsed.error.flatten() });
    }
    const { email, password, name } = parsed.data;

    // Check existing user without leaking the result. We always return 200 to
    // the client, regardless — the email reveals existence, not the response.
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      const passwordHash = await hashPassword(password);
      const user = await prisma.user.create({
        data: { email, name, passwordHash },
      });

      // Generate verify token, store HASH in Redis, send PLAINTEXT in email link.
      const { token, hash } = generateOneTimeToken();
      await storeEmailVerifyToken(user.id, hash);
      await sendVerifyEmail(email, name, token);
    }
    // else: silently no-op. The email will say nothing if the address is in use.

    return reply.send({ message: 'If the email is available, a verification link has been sent.' });
  });

  // -------------------------------------------------------------------------
  // POST /auth/verify-email
  // -------------------------------------------------------------------------
  app.post('/auth/verify-email', async (req, reply) => {
    const parsed = VerifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid token format' });
    }

    const userId = await consumeEmailVerifyToken(hashToken(parsed.data.token));
    if (!userId) {
      return reply.code(400).send({ error: 'Invalid or expired token' });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    });

    return reply.send({ message: 'Email verified.' });
  });

  // -------------------------------------------------------------------------
  // POST /auth/login
  // -------------------------------------------------------------------------
  app.post('/auth/login', async (req, reply) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid input' });
    }
    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({ where: { email } });
    // Fail closed even if the user doesn't exist. Note: still vulnerable to
    // timing-based enumeration if bcrypt timing is observable. We could run
    // a dummy bcrypt.compare on missing-user paths to flatten timing — left
    // as a hardening task.
    if (!user) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }

    return issueSession(reply, user);
  });

  // -------------------------------------------------------------------------
  // POST /auth/refresh — rotates refresh token
  // -------------------------------------------------------------------------
  app.post('/auth/refresh', async (req, reply) => {
    const cookieToken = req.cookies[REFRESH_COOKIE];
    if (!cookieToken) {
      return reply.code(401).send({ error: 'No refresh token' });
    }

    // Decode the userId out of the JWT-less refresh flow: we don't know who
    // owns this token from the cookie alone, so we send (userId, hash) pairs
    // to consume — but that requires knowing userId. Solution: include the
    // userId alongside the random part. We use the format "<userId>.<random>".
    const dotIdx = cookieToken.indexOf('.');
    if (dotIdx <= 0) {
      return reply.code(401).send({ error: 'Malformed refresh token' });
    }
    const userId = cookieToken.slice(0, dotIdx);
    const randomPart = cookieToken.slice(dotIdx + 1);

    const valid = await consumeRefreshToken(userId, hashToken(randomPart));
    if (!valid) {
      // Either the token was already used, expired, or never existed. In all
      // cases force a re-login. As a safety measure, revoke ALL of the user's
      // refresh tokens — if a stolen token is being replayed, kill every session.
      await revokeAllRefreshTokens(userId);
      return reply.code(401).send({ error: 'Invalid refresh token' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return reply.code(401).send({ error: 'User not found' });

    return issueSession(reply, user);
  });

  // -------------------------------------------------------------------------
  // POST /auth/logout — clears cookie + revokes refresh token
  // -------------------------------------------------------------------------
  app.post('/auth/logout', async (req, reply) => {
    const cookieToken = req.cookies[REFRESH_COOKIE];
    if (cookieToken) {
      const dotIdx = cookieToken.indexOf('.');
      if (dotIdx > 0) {
        const userId = cookieToken.slice(0, dotIdx);
        const randomPart = cookieToken.slice(dotIdx + 1);
        await consumeRefreshToken(userId, hashToken(randomPart));
      }
    }
    clearRefreshCookie(reply);
    return reply.send({ message: 'Logged out.' });
  });

  // -------------------------------------------------------------------------
  // GET /auth/me — current user (used by web app to bootstrap state)
  // -------------------------------------------------------------------------
  app.get('/auth/me', { preHandler: requireAuth }, async (req, reply) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return reply.code(404).send({ error: 'Not found' });
    return reply.send({ user: publicUser(user) });
  });

  // -------------------------------------------------------------------------
  // POST /auth/password/reset-request
  // -------------------------------------------------------------------------
  app.post('/auth/password/reset-request', async (req, reply) => {
    const parsed = RequestPasswordResetSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

    const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
    if (user) {
      const { token, hash } = generateOneTimeToken();
      await storePasswordResetToken(user.id, hash);
      await sendPasswordResetEmail(user.email, user.name, token);
    }
    // Same response either way to prevent email enumeration.
    return reply.send({ message: 'If that email exists, a reset link has been sent.' });
  });

  // -------------------------------------------------------------------------
  // POST /auth/password/reset
  // -------------------------------------------------------------------------
  app.post('/auth/password/reset', async (req, reply) => {
    const parsed = ResetPasswordSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid input' });

    const { token, password } = parsed.data;
    const userId = await consumePasswordResetToken(hashToken(token));
    if (!userId) return reply.code(400).send({ error: 'Invalid or expired token' });

    const passwordHash = await hashPassword(password);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash } });

    // Revoke every refresh token — force the user to log in again everywhere.
    // Defends against the case where the reset was triggered by an attacker.
    await revokeAllRefreshTokens(userId);

    return reply.send({ message: 'Password updated. Please log in.' });
  });

  // ---- helpers below ------------------------------------------------------

  async function issueSession(
    reply: FastifyReply,
    user: {
      id: string;
      email: string;
      name: string;
      role: 'CUSTOMER' | 'ADMIN';
      emailVerifiedAt: Date | null;
    },
  ) {
    const accessToken = signAccessToken({ sub: user.id, email: user.email, role: user.role });

    // Refresh token = "<userId>.<random>". The userId is non-secret (already
    // in the JWT) and lets the refresh handler consume the token without a
    // separate Redis lookup to identify the user.
    const { token: random, hash } = generateRefreshToken();
    const refreshCookie = `${user.id}.${random}`;
    await storeRefreshToken(user.id, hash);

    setRefreshCookie(reply, refreshCookie);

    return reply.send({
      user: publicUser(user),
      accessToken,
      expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    });
  }
}

// ---- cookie helpers (module-level so logout can use the same options) -------

function setRefreshCookie(reply: FastifyReply, value: string) {
  void reply.setCookie(REFRESH_COOKIE, value, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/auth',
    maxAge: env.REFRESH_TOKEN_TTL_SECONDS,
  });
}

function clearRefreshCookie(reply: FastifyReply) {
  void reply.clearCookie(REFRESH_COOKIE, { path: '/auth' });
}
