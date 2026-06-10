# Security

This document is the threat model, OWASP Top 10 checklist, and incident
response cheatsheet. Update it when behavior changes.

## Threat model

### Assets we're protecting

| Asset                             | Why it matters                                                      |
| --------------------------------- | ------------------------------------------------------------------- |
| User passwords (hashed)           | Account takeover, password reuse cascades                           |
| Session tokens (refresh + access) | Account takeover without a password                                 |
| Customer PII (email, address)     | Privacy violation, GDPR fines                                       |
| Payment data                      | We never see card numbers (Stripe-hosted Checkout). Token IDs only. |
| Order history                     | Privacy + business intelligence                                     |
| Stripe API key, JWT secret        | Wide blast radius if leaked                                         |

### Attackers we model

1. **Opportunistic internet attacker** — random scanning, credential stuffing
2. **Logged-in customer** — privilege escalation, accessing other users' data
3. **Compromised dependency** — supply-chain attack via npm
4. **Insider with code access** — limited; PR review + branch protection

### Trust boundaries

```
[browser] ── HTTPS ── [CloudFront] ── HTTPS ── [ALB] ── [ECS API task] ── [RDS / Redis / S3 / Stripe]
                                                                        \__ [SES] (email)
```

We trust nothing in the **browser**. Every API call validates input server-side.
We trust the **internal VPC**: ECS → RDS within a VPC is unauthenticated TCP at
the network layer. The DB password is for defense in depth.

## OWASP Top 10 (2021) checklist

| #   | Category                  | Status | Notes                                                                                                          |
| --- | ------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| A01 | Broken access control     | ✅     | `requireAuth` + `requireRole` on every protected route. Order endpoints scope to `userId`.                     |
| A02 | Cryptographic failures    | ✅     | bcrypt cost 12 for passwords; SHA-256 for token-store hashing; TLS terminated at ALB.                          |
| A03 | Injection                 | ✅     | Prisma uses parameterized queries; no string SQL. Zod validates every body/param.                              |
| A04 | Insecure design           | ✅     | Money in integer cents; refresh-token rotation; idempotency table for webhooks; transactional order creation.  |
| A05 | Security misconfiguration | ✅     | Helmet headers; strict CORS allowlist; pinned API versions (Stripe, Prisma).                                   |
| A06 | Vulnerable components     | ✅     | Dependabot weekly + Trivy in CI; `pnpm audit` in CI.                                                           |
| A07 | Identification & auth     | ✅     | Generic responses for signup/reset (no email enumeration); reset revokes all sessions.                         |
| A08 | Software/data integrity   | ✅     | Stripe webhook signature verified; lockfile committed; CI uses `--frozen-lockfile`.                            |
| A09 | Logging & monitoring      | ✅     | Pino structured JSON; AuditLog table for sensitive actions; Sentry for errors; Prometheus metrics.             |
| A10 | SSRF                      | ➖     | We don't fetch user-supplied URLs server-side. Image uploads go to S3 via presigned PUT (we generate the URL). |

## Mitigations in place

- **CSRF** — `requireSafeOrigin` checks the `Origin` / `Referer` header on cookie-auth endpoints; `SameSite=Lax` cookie attribute as a second layer.
- **XSS** — React escapes by default; we never use `dangerouslySetInnerHTML`. Email templates HTML-escape user content.
- **Clickjacking** — Helmet sets `X-Frame-Options: DENY`.
- **Brute force** — Redis-backed rate limit (100 req/min/IP, 100 req/min/user). Login failures rate-limited specifically (Phase 7+ todo: per-account lockout).
- **Mass assignment** — Zod schemas only accept known fields; Prisma `data: parsed.data` never spreads unknown keys.
- **Email enumeration** — Signup, password reset, and verify all return generic 200 messages regardless of whether the email exists.
- **Webhook replay** — `WebhookEvent` table with `(provider, eventId)` UNIQUE constraint. Duplicate deliveries are no-ops.
- **Oversell** — Stock decrement uses `updateMany WHERE stock >= quantity` inside a transaction. Failure rolls back the whole order.
- **PCI** — Stripe-hosted Checkout keeps us in **SAQ-A** scope (no card data ever touches our servers).

## Known gaps / future work

- [ ] Per-account login lockout after N failed attempts (currently only IP-based rate limit)
- [ ] Bot detection / hCaptcha on signup
- [ ] WAF managed rules in front of the ALB (planned for Phase 8 / Terraform)
- [ ] CSRF tokens (currently rely on Origin check) — add if cookie-based mutations expand significantly
- [ ] Content Security Policy (CSP) on the web app — currently disabled for dev simplicity
- [ ] Encrypted columns for sensitive PII at rest (Postgres TDE handles disk-level; column-level for "extra")
- [ ] Automatic refund on stock-decrement failure during webhook (currently manual)
- [ ] Secret rotation runbook + dual-key window for JWT_SECRET rotation

## Reporting a vulnerability

Email **security@example.com**. We respond within 24h on weekdays. Do not file public GitHub issues for security problems.
