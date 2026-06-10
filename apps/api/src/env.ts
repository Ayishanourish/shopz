// Typed env loader. The pattern: parse process.env through Zod at startup.
// If anything is missing or malformed, the server REFUSES to start with a clear error.
// This is far better than discovering at 3am that PORT was undefined and silently became NaN.
import 'dotenv/config'; // Loads .env into process.env. Safe in prod — file just doesn't exist there.

import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001), // coerce: env vars are always strings.
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  // Token lifetimes. Short access token + longer rotating refresh token is the
  // standard pattern: a leaked access token is dangerous for ~15 minutes max.
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900), // 15 min
  REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(2592000), // 30 days

  // Public-facing URL of the web app. Used to build links in emails
  // ("click to verify", "reset your password") and Stripe success/cancel URLs.
  APP_URL: z.string().url(),

  // Public-facing URL of the API. Stripe webhooks need a fully-qualified URL
  // when we tell Stripe where to send events. In dev we use ngrok / Stripe CLI
  // forwarding; in prod this is the ALB DNS name.
  API_PUBLIC_URL: z.string().url().default('http://localhost:3001'),

  CORS_ORIGINS: z
    .string()
    .default('')
    .transform((s) =>
      s
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    ),

  STRIPE_SECRET_KEY: z.string().startsWith('sk_'),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_'),

  S3_ENDPOINT: z.string().url().optional(), // Optional: undefined means "use real AWS S3".
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z.coerce.boolean().default(false),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().min(1),

  // === Observability ===
  // All optional. Each integration is a no-op when its config is missing —
  // dev never has to set these.
  // preprocess(): treat empty string as undefined so `KEY=` in .env counts as unset.
  SENTRY_DSN: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().url().optional(),
  ),
  // The release tag attached to events; lets you correlate errors with deploys.
  SENTRY_RELEASE: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional(),
  ),
  // Enable/disable Prometheus /metrics. Off by default in dev, on in prod.
  METRICS_ENABLED: z.coerce.boolean().default(false),
});

// Parse once at module load. The cast here is the public type — `Env`.
const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Print every missing/invalid field, then exit. Don't try to "best-effort" run.
  // eslint-disable-next-line no-console
  console.error('Invalid environment variables:\n', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
