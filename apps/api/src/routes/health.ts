import type { FastifyInstance } from 'fastify';

import { prisma } from '../db.js';
import { redis } from '../redis.js';

// Two endpoints because they answer different questions:
//
//   /healthz  ("liveness")  -> "Is the process alive?"
//                              If this fails, ECS should KILL the task and restart.
//                              Must NOT depend on DB/Redis — a flaky DB shouldn't kill the app.
//
//   /readyz   ("readiness") -> "Can this task serve traffic right now?"
//                              If this fails, ALB removes the task from rotation but
//                              does NOT kill it. Used during cold start, DB blips,
//                              or graceful shutdown.
export async function healthRoutes(app: FastifyInstance) {
  app.get('/healthz', async () => ({ status: 'ok' }));

  app.get('/readyz', async (req, reply) => {
    // Run the dependency checks in parallel — readiness should be fast.
    // Each check has its own try/catch so we can report which one failed.
    const [dbResult, redisResult] = await Promise.allSettled([
      // SELECT 1 is the cheapest possible Postgres round-trip. Confirms TCP +
      // auth + the connection pool can hand us a live connection.
      prisma.$queryRaw`SELECT 1`,
      // PING returns "PONG". Same idea — round-trip the connection.
      redis.ping(),
    ]);

    const checks = {
      db: dbResult.status === 'fulfilled' ? 'ok' : 'fail',
      redis: redisResult.status === 'fulfilled' ? 'ok' : 'fail',
    };

    const ok = checks.db === 'ok' && checks.redis === 'ok';

    if (!ok) {
      req.log.warn({ checks }, 'Readiness check failed');
      // 503 tells the load balancer to skip this task. ECS will keep it
      // running (so /healthz still passes) and route traffic elsewhere.
      return reply.status(503).send({ status: 'not_ready', checks });
    }

    return reply.send({ status: 'ready', checks });
  });
}
