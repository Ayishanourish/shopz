import { defineConfig, devices } from '@playwright/test';

// Playwright config. We test against the local dev stack so the test is
// fast + deterministic. In CI we'd start the stack via a service container
// and point baseURL at it.
export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: false, // serial — the seeded data is shared state
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['html'], ['github']] : 'list',

  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
