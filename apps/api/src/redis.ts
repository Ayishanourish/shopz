// Redis client. We use ioredis because:
//   - Mature, battle-tested, supports Sentinel/Cluster out of the box
//   - Auto-reconnects with backoff (configured below)
//   - Same client works locally (single node) and in prod (ElastiCache primary+replica)
//
// Used for: rate limiting (Phase 7), session/refresh-token store (Phase 3),
// idempotency-key cache (Phase 6), and short-lived response caching.
import Redis, { type RedisOptions } from 'ioredis';

import { env } from './env.js';

const options: RedisOptions = {
  // Reconnect with exponential backoff up to 2s. ioredis queues commands
  // sent during a disconnect — they fire when the connection returns.
  retryStrategy: (times) => Math.min(times * 100, 2000),
  // Limit the queue so a long outage doesn't hold thousands of pending commands.
  maxRetriesPerRequest: 3,
  // For TLS-enabled ElastiCache the URL will be `rediss://...` and ioredis
  // turns on TLS automatically. No extra config needed here.
  enableReadyCheck: true,
  lazyConnect: false,
};

export const redis = new Redis(env.REDIS_URL, options);

redis.on('error', (err) => {
  // Don't crash the process — connection issues are transient. Log and move on.
  // Health endpoints will reflect the real state via redis.ping().
  // eslint-disable-next-line no-console
  console.error('[redis] error:', err.message);
});

/** Closes the Redis connection. Called from graceful shutdown. */
export async function disconnectRedis(): Promise<void> {
  await redis.quit();
}
