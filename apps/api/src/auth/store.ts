// Redis-backed storage for auth-related secrets.
//
// We store three kinds of tokens, each with its own key prefix and TTL:
//
//   refresh:<userId>:<tokenHash> -> "1"          (TTL: REFRESH_TOKEN_TTL_SECONDS, ~30 days)
//   verify:<tokenHash>           -> "<userId>"   (TTL: 24 hours)
//   pwreset:<tokenHash>          -> "<userId>"   (TTL: 1 hour)
//
// Why store the HASH and not the plaintext? Defense in depth — if a Redis dump
// leaks, an attacker can't replay tokens. They'd need the plaintext (which only
// ever lived in the user's cookie or email link).
//
// Why include userId in the refresh key? So we can revoke ALL of a user's
// refresh tokens at once (e.g. on password change) with a single SCAN+DEL.
import { env } from '../env.js';
import { redis } from '../redis.js';

// ----- refresh tokens --------------------------------------------------------

const REFRESH_PREFIX = 'refresh:';

export async function storeRefreshToken(userId: string, tokenHash: string): Promise<void> {
  await redis.set(
    `${REFRESH_PREFIX}${userId}:${tokenHash}`,
    '1',
    'EX',
    env.REFRESH_TOKEN_TTL_SECONDS,
  );
}

export async function consumeRefreshToken(userId: string, tokenHash: string): Promise<boolean> {
  // Atomic: either the token existed and we delete it, or we don't.
  // Returning the deletion count tells us if the token was valid.
  const deleted = await redis.del(`${REFRESH_PREFIX}${userId}:${tokenHash}`);
  return deleted === 1;
}

/** Revoke every refresh token for a user (e.g. on password reset). */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  const pattern = `${REFRESH_PREFIX}${userId}:*`;
  // SCAN over the keyspace in chunks. Don't use KEYS in prod — it's O(N) and blocks Redis.
  const stream = redis.scanStream({ match: pattern, count: 100 });
  for await (const keys of stream) {
    if (Array.isArray(keys) && keys.length > 0) {
      await redis.del(...keys);
    }
  }
}

// ----- email-verify tokens ---------------------------------------------------

const VERIFY_PREFIX = 'verify:';
const VERIFY_TTL_SECONDS = 24 * 60 * 60; // 24h

export async function storeEmailVerifyToken(userId: string, tokenHash: string): Promise<void> {
  await redis.set(`${VERIFY_PREFIX}${tokenHash}`, userId, 'EX', VERIFY_TTL_SECONDS);
}

export async function consumeEmailVerifyToken(tokenHash: string): Promise<string | null> {
  const key = `${VERIFY_PREFIX}${tokenHash}`;
  // GETDEL returns the value and deletes the key in one round-trip — ensures
  // single-use semantics even under racing requests.
  const userId = await redis.getdel(key);
  return userId;
}

// ----- password-reset tokens -------------------------------------------------

const PWRESET_PREFIX = 'pwreset:';
const PWRESET_TTL_SECONDS = 60 * 60; // 1h — shorter window because higher impact

export async function storePasswordResetToken(userId: string, tokenHash: string): Promise<void> {
  await redis.set(`${PWRESET_PREFIX}${tokenHash}`, userId, 'EX', PWRESET_TTL_SECONDS);
}

export async function consumePasswordResetToken(tokenHash: string): Promise<string | null> {
  return redis.getdel(`${PWRESET_PREFIX}${tokenHash}`);
}
