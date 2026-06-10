// Prisma client singleton.
//
// Why a singleton? Each PrismaClient instance opens its own connection pool.
// In serverless/dev-with-watch-mode, naive `new PrismaClient()` per import
// quickly exhausts your DB's max connections. We export ONE instance.
//
// In production we set `log` to errors only — query logs balloon CloudWatch costs.
// In dev we surface query logs at debug level so you can see what Prisma sends.
import { PrismaClient } from '@prisma/client';

import { env } from './env.js';

// Reuse the client across HMR reloads in development. Without this, every save
// would create a fresh client and leak connections until Postgres rejects new ones.
declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__prisma ??
  new PrismaClient({
    log:
      env.NODE_ENV === 'development'
        ? [
            { level: 'warn', emit: 'event' },
            { level: 'error', emit: 'event' },
          ]
        : [{ level: 'error', emit: 'event' }],
  });

if (env.NODE_ENV !== 'production') {
  globalThis.__prisma = prisma;
}

/** Closes the connection pool. Called from graceful-shutdown in index.ts. */
export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
}
