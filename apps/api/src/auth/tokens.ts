// Token utilities. We use TWO different token types, each with a specific job:
//
//   1. Access token  -> JWT, 15 min, signed with JWT_SECRET (HS256).
//                       Sent in Authorization: Bearer <token> header.
//                       Stateless: server validates by checking the signature
//                       and expiry; no DB lookup.
//                       If leaked, exposure is bounded by its short TTL.
//
//   2. Refresh token -> Random opaque 32-byte hex string, 30 days.
//                       Stored hashed in Redis with the user id.
//                       Sent only via httpOnly + Secure + SameSite=Lax cookie.
//                       On every refresh we ROTATE — old token is destroyed,
//                       new one issued. If an attacker steals one and uses it,
//                       the legitimate user's next refresh fails -> they re-login.
//
// We deliberately do NOT use JWT for refresh: opaque tokens are easier to
// revoke (just delete from Redis) and don't leak data if logged accidentally.
import { createHash, randomBytes } from 'node:crypto';

import jwt from 'jsonwebtoken';

import { env } from '../env.js';

export interface AccessTokenPayload {
  sub: string; // user id
  email: string;
  role: 'CUSTOMER' | 'ADMIN';
}

/** Sign a short-lived access token. Throws if env.JWT_SECRET is missing. */
export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  });
}

/** Verify and decode. Throws on invalid signature or expiry. */
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
  if (typeof decoded === 'string') {
    throw new Error('Unexpected string payload');
  }
  // jwt.verify returns JwtPayload (which includes iat, exp, etc.) — narrow it:
  return {
    sub: String(decoded.sub),
    email: String((decoded as Record<string, unknown>).email),
    role: (decoded as Record<string, unknown>).role as 'CUSTOMER' | 'ADMIN',
  };
}

/**
 * Generate a fresh opaque refresh token + its hash. We store ONLY the hash in
 * Redis; the plaintext goes to the client (in a cookie). At verification time
 * we hash the incoming cookie value and look it up. This way a Redis dump can't
 * be used to forge cookies.
 */
export function generateRefreshToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('hex'); // 64 hex chars, 256 bits of entropy
  const hash = hashToken(token);
  return { token, hash };
}

/** Same hashing primitive used for refresh tokens, email-verify tokens, and password-reset tokens. */
export function hashToken(token: string): string {
  // SHA-256 is fine here: input is already 256 bits of randomness, so hashing
  // is just providing a fixed-length lookup key — bcrypt's slowness would be
  // pure overhead.
  return createHash('sha256').update(token).digest('hex');
}

/** Generate a single-use email/reset token (32 bytes, 64 hex chars). */
export function generateOneTimeToken(): { token: string; hash: string } {
  return generateRefreshToken(); // same primitive
}
