// k6 smoke load test. Run before each prod deploy to confirm baseline.
//
// Profile: 5 virtual users ramping over 30s, total ~1 minute. Tiny but enough
// to catch obvious regressions (50% error rate, p95 above 1s). Not a real
// stress test — that's a separate script with bigger numbers.
//
// Run:
//   k6 run --env BASE_URL=http://localhost:3001 load-tests/smoke.js
//
// Install k6: `brew install k6` (Mac) or see https://k6.io/docs/getting-started/installation/

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '10s', target: 5 },   // ramp to 5 VUs
    { duration: '30s', target: 5 },   // hold
    { duration: '10s', target: 0 },   // ramp down
  ],
  thresholds: {
    // Fail the run if these bounds are exceeded. CI uses the exit code.
    http_req_failed: ['rate<0.01'],            // < 1% errors
    http_req_duration: ['p(95)<800'],          // p95 under 800ms
    'http_req_duration{name:ProductsList}': ['p(95)<500'],
    'http_req_duration{name:ProductDetail}': ['p(95)<400'],
  },
};

const BASE = __ENV.BASE_URL || 'http://localhost:3001';

export default function () {
  // Health
  let res = http.get(`${BASE}/healthz`, { tags: { name: 'Healthz' } });
  check(res, { 'healthz 200': (r) => r.status === 200 });

  // Catalog list — the hot read path.
  res = http.get(`${BASE}/products?pageSize=24`, { tags: { name: 'ProductsList' } });
  check(res, {
    'products 200': (r) => r.status === 200,
    'products has items': (r) => JSON.parse(r.body).items.length > 0,
  });

  // Pick a random product and fetch detail.
  const items = JSON.parse(res.body).items;
  if (items.length > 0) {
    const slug = items[Math.floor(Math.random() * items.length)].slug;
    res = http.get(`${BASE}/products/${slug}`, { tags: { name: 'ProductDetail' } });
    check(res, { 'detail 200': (r) => r.status === 200 });
  }

  // Categories rarely change — should be cache-friendly.
  res = http.get(`${BASE}/categories`, { tags: { name: 'Categories' } });
  check(res, { 'categories 200': (r) => r.status === 200 });

  sleep(1); // realistic user think time
}
