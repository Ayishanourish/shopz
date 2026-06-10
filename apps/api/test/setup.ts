// Vitest setup. Runs once before any test file. Sets harmless defaults for
// every env var the API requires, so tests don't fail in env validation
// when credentials are missing. CI overrides DATABASE_URL/REDIS_URL via the
// service container ports — those win over our defaults.
process.env.NODE_ENV ??= 'test';
process.env.LOG_LEVEL ??= 'warn'; // keep test output readable
// PORT intentionally omitted — tests use app.inject() and never bind a port.
// env.ts's default of 3001 satisfies the schema.
process.env.DATABASE_URL ??= 'postgresql://shop:shop@localhost:5432/shop';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_SECRET ??= 'test-secret-thats-at-least-32-characters-long-1234';
process.env.STRIPE_SECRET_KEY ??= 'sk_test_dummy';
process.env.STRIPE_WEBHOOK_SECRET ??= 'whsec_dummy';
process.env.S3_BUCKET ??= 'test';
process.env.S3_ACCESS_KEY_ID ??= 'test';
process.env.S3_SECRET_ACCESS_KEY ??= 'test';
process.env.SMTP_HOST ??= 'localhost';
process.env.SMTP_PORT ??= '1025';
process.env.EMAIL_FROM ??= 'test@example.com';
process.env.CORS_ORIGINS ??= 'http://localhost:5173';
process.env.APP_URL ??= 'http://localhost:5173';
