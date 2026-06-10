import { defineConfig } from 'vitest/config';

// Vitest config. Default behavior would just work, but we set a longer timeout
// for tests that hit the DB and a setup file to wire env defaults so the tests
// don't need real Stripe/SES creds.
export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    testTimeout: 10_000,
    setupFiles: ['./test/setup.ts'],
  },
});
