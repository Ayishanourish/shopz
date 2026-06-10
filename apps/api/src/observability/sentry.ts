// Sentry integration. Captures uncaught exceptions and adds breadcrumbs for
// HTTP requests / DB queries via Sentry's automatic Node integrations.
//
// Design choice: a NO-OP when SENTRY_DSN is missing. Dev shouldn't pay the
// overhead and shouldn't need a Sentry account. Production sets the DSN
// via Secrets Manager and gets full reporting automatically.
import * as Sentry from '@sentry/node';
import type { FastifyInstance } from 'fastify';

import { env } from '../env.js';

let initialized = false;

/** Call ONCE, before buildServer(), so Sentry catches startup errors too. */
export function initSentry(): void {
  if (!env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    release: env.SENTRY_RELEASE,
    environment: env.NODE_ENV,
    // Tracing: 10% sample rate is a sane production default — adjust for traffic.
    tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
    // Don't ship PII to Sentry by default. Toggle on per-customer if asked
    // and you have explicit consent.
    sendDefaultPii: false,
  });
  initialized = true;
}

/**
 * Wire Sentry into Fastify so errors get captured with request context.
 * Call from buildServer().
 */
export function attachSentry(app: FastifyInstance): void {
  if (!initialized) return;
  app.addHook('onError', (req, _reply, err, done) => {
    Sentry.withScope((scope) => {
      scope.setTag('request_id', req.id);
      scope.setExtra('url', req.url);
      scope.setExtra('method', req.method);
      if (req.user) scope.setUser({ id: req.user.id, email: req.user.email });
      Sentry.captureException(err);
    });
    done();
  });
}

/** Manually capture an exception with extra context. */
export function captureException(err: unknown, context?: Record<string, unknown>): void {
  if (!initialized) return;
  if (context) {
    Sentry.withScope((scope) => {
      for (const [k, v] of Object.entries(context)) scope.setExtra(k, v);
      Sentry.captureException(err);
    });
  } else {
    Sentry.captureException(err);
  }
}
