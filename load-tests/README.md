# Load tests

[k6](https://k6.io) scripts for smoke + soak testing.

## Install k6

```bash
brew install k6                                  # macOS
# or: https://k6.io/docs/getting-started/installation/
```

## Run

### Smoke (~1 minute, against local)

```bash
k6 run --env BASE_URL=http://localhost:3001 load-tests/smoke.js
```

What it asserts:

- Error rate < 1%
- p95 latency < 800ms overall, < 500ms for `/products`, < 400ms for `/products/:slug`

The exit code is non-zero if any threshold is breached — wire into CI as
a smoke gate before promoting to prod.

### Against staging

```bash
k6 run --env BASE_URL=https://api-staging.example.com load-tests/smoke.js
```

## What's NOT here yet

- Soak / endurance test — would run for hours at sustained load
- Spike test — sudden 10× traffic
- Realistic mixed workload that includes auth + cart writes

These belong in a separate scenario file when you have enough traffic data
to know what "realistic" means.
