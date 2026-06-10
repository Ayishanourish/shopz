// Example integration test using Vitest + Fastify's `inject` (no real port).
//
// This file is a TEMPLATE — copy it for new endpoints. Real tests would use
// supertest + a running server, but `app.inject()` is faster (no socket) and
// gives the same coverage of route logic.
//
// Run with: pnpm --filter @shopping-app/api test
import { describe, expect, it, beforeAll, afterAll } from 'vitest';

import { buildServer } from '../src/server.js';

describe('health endpoints', () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /healthz returns ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/healthz' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('GET /readyz reports DB + Redis', async () => {
    const res = await app.inject({ method: 'GET', url: '/readyz' });
    // 200 if both DB + Redis are reachable in CI service containers,
    // 503 if either is down. Either is a valid expected shape.
    expect([200, 503]).toContain(res.statusCode);
    const body = res.json();
    expect(body.checks).toBeDefined();
    expect(body.checks.db).toMatch(/^(ok|fail)$/);
    expect(body.checks.redis).toMatch(/^(ok|fail)$/);
  });
});
