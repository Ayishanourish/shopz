// Builds (but does not start) the Fastify instance. Splitting "build" from "listen"
// makes the server testable: integration tests can `inject()` requests without
// opening a real port.
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import Fastify, { type FastifyInstance } from 'fastify';

import { env } from './env.js';
import { attachMetrics } from './observability/metrics.js';
import { attachSentry } from './observability/sentry.js';
import { redis } from './redis.js';
import { adminCategoryRoutes } from './routes/admin/categories.js';
import { adminProductRoutes } from './routes/admin/products.js';
import { adminUploadRoutes } from './routes/admin/uploads.js';
import { authRoutes } from './routes/auth.js';
import { cartRoutes } from './routes/cart.js';
import { categoryRoutes } from './routes/categories.js';
import { checkoutRoutes } from './routes/checkout.js';
import { healthRoutes } from './routes/health.js';
import { orderRoutes } from './routes/orders.js';
import { productRoutes } from './routes/products.js';
import { webhookRoutes } from './routes/webhooks.js';

export async function buildServer(): Promise<FastifyInstance> {
  const app = Fastify({
    // Pino is Fastify's built-in logger — fast structured JSON. In dev we pretty-print;
    // in prod we keep raw JSON so CloudWatch / Datadog / Loki can parse it.
    logger: {
      level: env.LOG_LEVEL,
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss.l' } }
          : undefined,
      // Redact sensitive fields from logs. Add more as you discover them in code review.
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token'],
        censor: '[REDACTED]',
      },
    },
    // Generate a request ID per request and attach it to every log line.
    // Trust the X-Request-Id header from upstream (ALB) so we can trace across services.
    genReqId: (req) => (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID(),
    // Trust the proxy (ALB) for client IP / protocol. Required for rate limiting by IP to work.
    trustProxy: true,
  });

  // === Security headers ===
  // Helmet sets a dozen sensible HTTP headers (X-Frame-Options, CSP, etc.).
  // These mitigate clickjacking, MIME sniffing, and various XSS classes.
  await app.register(helmet, {
    contentSecurityPolicy: false, // CSP is web-app concern, set on the static host. API responses don't render HTML.
  });

  // === CORS ===
  // STRICT allowlist. With cookies/credentials, '*' is forbidden by browsers anyway.
  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    credentials: true,
  });

  // === Cookies ===
  // Used by refresh-token flow (httpOnly cookie that the JS layer can't touch).
  await app.register(cookie);

  // === Raw body capture (for Stripe webhook signature verification) ===
  // Stripe signs the EXACT bytes of the request body. Fastify's default JSON
  // parser would already have parsed and discarded them by the time our
  // handler runs. We replace the parser with one that keeps the original
  // string on req.rawBody, then continues to JSON.parse for normal endpoints.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    req.rawBody = body as string;
    try {
      done(null, body ? JSON.parse(body as string) : {});
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  // === Helpful error helpers ===
  // Adds `reply.notFound()`, `reply.unauthorized()`, etc. — readable code, consistent shape.
  await app.register(sensible);

  // === Rate limiting ===
  // First defense against credential stuffing and brute-force. Redis-backed
  // so every ECS task shares one counter — without this, a 100 req/min limit
  // becomes 100*N with N tasks behind the load balancer.
  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    redis,
    // Counters self-expire via Redis TTL, so we don't need a separate sweeper.
    nameSpace: 'rl:',
    // The per-route key — IP for anon, userId once authenticated.
    keyGenerator: (req) => req.user?.id ?? req.ip,
  });

  // === Observability ===
  // Both no-ops if their config is missing (no DSN -> Sentry skips,
  // METRICS_ENABLED=false -> /metrics not registered).
  attachSentry(app);
  attachMetrics(app);

  // === Routes ===
  // Each domain gets its own plugin. Loading order matters for shared hooks
  // but not for unrelated routes — keep this list alphabetical so it stays
  // easy to scan as it grows.
  await app.register(authRoutes);
  await app.register(cartRoutes);
  await app.register(categoryRoutes);
  await app.register(checkoutRoutes);
  await app.register(healthRoutes);
  await app.register(orderRoutes);
  await app.register(productRoutes);
  await app.register(webhookRoutes);
  // Admin routes — every endpoint is gated by requireAuth + requireRole('ADMIN').
  await app.register(adminCategoryRoutes);
  await app.register(adminProductRoutes);
  await app.register(adminUploadRoutes);

  // === Centralized error handler ===
  // Anything thrown (or rejected) bubbles up here. We log, then return a sanitized response.
  // Never leak stack traces to clients in production.
  app.setErrorHandler((err, req, reply) => {
    req.log.error({ err }, 'Request failed');
    const status = err.statusCode ?? 500;
    void reply.status(status).send({
      error: status >= 500 ? 'Internal Server Error' : err.message,
      requestId: req.id,
    });
  });

  return app;
}
