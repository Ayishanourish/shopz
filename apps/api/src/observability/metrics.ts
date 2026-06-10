// Prometheus metrics. Three classic RED metrics + Node defaults.
//
//   R - Rate     : http_requests_total       counter, labeled by route+status
//   E - Errors   : (subset of above where status >= 500)
//   D - Duration : http_request_duration     histogram, labeled by route
//
// Plus prom-client's collectDefaultMetrics() which gives us Node memory, GC,
// event loop lag, etc. for free.
//
// The /metrics endpoint is text-based per the Prometheus exposition format.
// In prod it's scraped by the CloudWatch agent / Prometheus / Datadog agent.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import client, { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

import { env } from '../env.js';

const registry = new Registry();
collectDefaultMetrics({ register: registry });

const requests = new Counter({
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  // Use the route TEMPLATE (e.g. /products/:slug) as the label, not the URL —
  // otherwise high-cardinality URLs (every product) explode the metric set.
  labelNames: ['method', 'route', 'status'] as const,
  registers: [registry],
});

const duration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'] as const,
  // Buckets cover the realistic API latency range.
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
});

/** Register hooks + /metrics endpoint. No-op if METRICS_ENABLED=false. */
export function attachMetrics(app: FastifyInstance): void {
  if (!env.METRICS_ENABLED) return;

  app.addHook('onResponse', (req: FastifyRequest, reply: FastifyReply, done) => {
    // routerPath is the matched template (or undefined for 404s).
    const route = req.routeOptions?.url ?? req.url ?? 'unknown';
    const labels = {
      method: req.method,
      route,
      status: String(reply.statusCode),
    };
    requests.inc(labels);
    duration.observe(labels, reply.elapsedTime / 1000);
    done();
  });

  app.get('/metrics', async (_req, reply) => {
    const body = await registry.metrics();
    void reply.header('Content-Type', registry.contentType);
    return reply.send(body);
  });

  // Re-export client so callers can register custom metrics elsewhere if needed.
  void client;
}
