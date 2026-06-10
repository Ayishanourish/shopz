// Entry point. Boots the server and wires graceful shutdown.
//
// Why graceful shutdown matters in production:
//   - ECS sends SIGTERM, then SIGKILL after 30s. We must drain in-flight requests
//     within that window or we return 5xx to real users.
//   - On deploy, ALB stops routing new traffic to a task ~5s before SIGTERM.
//     We close the HTTP listener (no new connections) and let in-flight finish.

import { bootstrapBucket } from './aws/s3.js';
import { disconnectDb } from './db.js';
import { env } from './env.js';
import { initSentry } from './observability/sentry.js';
import { disconnectRedis } from './redis.js';
import { buildServer } from './server.js';

// Sentry must be initialized before anything else — we want it to capture
// startup errors, schema validation failures, etc.
initSentry();

async function main() {
  const app = await buildServer();

  // Best-effort: ensure the local MinIO bucket exists with CORS configured.
  // Skipped automatically against real AWS S3 (Terraform owns the bucket there).
  try {
    await bootstrapBucket((msg) => app.log.info(msg));
  } catch (err) {
    app.log.warn({ err }, 'bucket bootstrap failed — uploads may not work');
  }

  await app.listen({ port: env.PORT, host: '0.0.0.0' });

  // Translate Node signals into a single shutdown path.
  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutdown signal received, draining...');
    try {
      await app.close(); // Stops accepting new conns; waits for in-flight to finish.
      await disconnectDb(); // Close Prisma's connection pool cleanly.
      await disconnectRedis(); // Close Redis connection cleanly.
      app.log.info('Shutdown complete');
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'Forced shutdown after error');
      process.exit(1);
    }
  };

  // Container orchestrators use SIGTERM. Ctrl-C in dev sends SIGINT.
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  // An uncaught exception means program state is unknown — best to crash and let
  // the orchestrator restart us. Same logic for unhandled rejections.
  process.on('uncaughtException', (err) => {
    app.log.fatal({ err }, 'Uncaught exception');
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    app.log.fatal({ reason }, 'Unhandled promise rejection');
    process.exit(1);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start server:', err);
  process.exit(1);
});
