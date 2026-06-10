# Architecture

## High level

```
                     ┌─────────────────────┐
   browser ───────► │  CloudFront (CDN)   │
                     └──────────┬──────────┘
                                │
                  ┌─────────────┼─────────────┐
                  │             │             │
                  ▼             ▼             ▼
          ┌──────────┐    ┌──────────┐   ┌──────────┐
          │ S3 (web  │    │   ALB    │   │   S3     │
          │  static) │    └────┬─────┘   │ (images) │
          └──────────┘         │         └──────────┘
                               │
                     ┌─────────┴──────────┐
                     │                    │
                     ▼                    ▼
              ┌──────────────┐    ┌───────────────┐
              │  ECS: api    │    │  ECS: web*    │
              │ (Fastify)    │    │  (nginx)      │
              └──────┬───────┘    └───────────────┘
                     │
        ┌────────────┼────────────┐
        ▼            ▼            ▼
  ┌──────────┐ ┌──────────┐ ┌──────────┐
  │   RDS    │ │ ElastiC. │ │   SES    │
  │ Postgres │ │  Redis   │ │  email   │
  └──────────┘ └──────────┘ └──────────┘
```

`*` web ECS service is optional — we may serve the SPA directly from S3 +
CloudFront and skip the nginx tier. Decided in Phase 8.

## Request lifecycle (browse a product page)

1. Browser loads `app.example.com/products/123`.
2. CloudFront serves `index.html` (no-cache) from S3 + the hashed JS bundles
   (immutable, 1-year cache).
3. React Router resolves the route; TanStack Query fires
   `GET api.example.com/products/123`.
4. ALB routes to a healthy `api` ECS task.
5. Fastify validates the request, hits the read replica via Prisma, returns
   JSON with `Cache-Control` headers tuned for the resource.
6. React renders. If the user clicks "Add to cart", a `POST /api/cart/items`
   goes through the same path; mutating endpoints carry an idempotency key.

## Cross-cutting concerns

- **Tracing:** Every request gets a UUID (or trusts upstream `X-Request-Id`).
  Pino logs include it; OpenTelemetry spans propagate it.
- **Auth:** Short-lived JWT (15min) in `Authorization` header for API calls;
  long-lived rotating refresh token in an httpOnly + Secure + SameSite=Lax cookie.
- **Money:** Always integer minor units paired with ISO-4217 currency code.
- **Idempotency:** Mutating endpoints accept `Idempotency-Key`; results cached in
  Redis with a 24h TTL.
- **Webhooks:** Stripe webhook handler verifies signature, then INSERTs into
  `WebhookEvent (eventId UNIQUE)` — duplicate deliveries are a no-op.

## Data model (high level)

See [packages/shared/src/schemas/](../packages/shared/src/schemas/) and
[apps/api/prisma/schema.prisma](../apps/api/prisma/schema.prisma) (Phase 2).

- `User` ─ has many ─► `Address`, `Order`, `Cart`
- `Cart` ─ has many ─► `CartItem` ─ refs ─► `Product`
- `Order` ─ has many ─► `OrderItem` (snapshot of price/name at time of purchase)
- `Order` ─ has one ─► `Payment` (Stripe session ID + status)
- `Product` ─ belongs to ─► `Category`; has many `ProductImage`
- `WebhookEvent` ─ idempotency table, indexed on `(provider, eventId)`

## Why these choices

- **Fastify over Express:** Built-in schema validation, faster, Pino logger
  integrated. Express is fine but you end up bolting on the same things.
- **Prisma over raw SQL / Knex:** Type-safe queries, migrations, decent
  N+1 detection. We accept the trade of less control for fewer footguns.
- **ECS Fargate over Lambda:** Long-running connections (Stripe webhooks
  retry, OpenTelemetry batch exporters) work better; predictable cost; easier
  to debug. Lambda is great for sporadic workloads — we're not that.
- **CloudFront + S3 for the SPA:** Cheaper and faster than running an nginx
  fleet; handles edge caching for free.

Detailed rationale per decision is captured in [docs/adr/](adr/).
