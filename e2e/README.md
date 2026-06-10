# E2E tests

Playwright tests that drive a real browser against the local dev stack.

## Run

```bash
# 1. Local stack must be running (in another terminal)
docker compose up -d
pnpm db:reset           # wipe + reseed for deterministic test data
pnpm dev                # api on :3001, web on :5173

# 2. Install Playwright browsers (one-off, ~150 MB download)
pnpm --filter @shopping-app/e2e install:browsers

# 3. Run
pnpm --filter @shopping-app/e2e test          # headless
pnpm --filter @shopping-app/e2e test:ui       # interactive watcher
```

## What's tested

- **smoke.spec.ts** — golden path: browse → product detail → add to cart →
  guest cart merge on login → proceed to checkout form.
- **smoke.spec.ts** — role gate: customer can't access /admin; admin can.

## What's NOT tested here

- Real Stripe checkout (requires live test keys and Stripe CLI webhook
  forwarding — covered manually).
- Email delivery (Mailhog reception is tested in the API integration tests
  in `apps/api/test/`).
- Image upload to S3 (covered by Phase 5 verification with curl).
