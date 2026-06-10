// Browser-side Sentry. No-op when VITE_SENTRY_DSN is missing — dev never
// needs a Sentry account.
//
// Call initSentry() from main.tsx BEFORE rendering React; the
// browserTracingIntegration auto-instruments fetch + history.
import * as Sentry from '@sentry/react';

export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn) return;

  Sentry.init({
    dsn,
    integrations: [Sentry.browserTracingIntegration()],
    // Lower sample rate in production for cost; keep high in dev / staging.
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
    environment: import.meta.env.MODE,
    // Don't ship URLs / IPs by default; set explicitly when needed.
    sendDefaultPii: false,
  });
}
