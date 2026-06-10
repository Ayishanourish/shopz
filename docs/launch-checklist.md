# Production launch checklist

Work through this before pointing real customers at the app.
None of it is optional in spirit; many items are skip-able if the trade-off is
explicit and accepted.

## Infrastructure

- [ ] AWS account billing alarms set (budget, anomaly detection)
- [ ] `infra/terraform/bootstrap` applied; state bucket + lock table + GitHub OIDC role exist
- [ ] Route 53 hosted zone exists for your domain
- [ ] Staging env applied (`terraform apply` in `envs/staging`)
- [ ] Prod env applied
- [ ] ACM certs validated (status `Issued`)
- [ ] CloudFront distribution deployed (status `Deployed`, ~15 min after apply)
- [ ] WAF rules in **block** mode (default rules + rate-based)
- [ ] RDS snapshots configured (PITR + 30-day retention in prod)
- [ ] RDS Multi-AZ on for prod
- [ ] ElastiCache replica + automatic failover on for prod
- [ ] VPC flow logs enabled
- [ ] GuardDuty enabled at the AWS account level
- [ ] AWS Config + Security Hub enabled
- [ ] Cross-region backup vault for RDS (optional but advised)

## Secrets & config

- [ ] Every Secrets Manager entry seeded with a real value (no `PLACEHOLDER`):
  - [ ] `shop-prod/jwt-secret` — 48+ random bytes
  - [ ] `shop-prod/stripe-secret-key` — Stripe live key (`sk_live_...`)
  - [ ] `shop-prod/stripe-webhook-secret` — from production Stripe webhook endpoint
  - [ ] `shop-prod/smtp-pass` — SES SMTP password
  - [ ] `shop-prod/sentry-dsn` — production Sentry project DSN
- [ ] SES out of sandbox (request production access)
- [ ] SES domain verified, DKIM + SPF + DMARC records published
- [ ] Stripe live mode webhook endpoint registered, pointing to `https://api.example.com/api/webhooks/stripe`
- [ ] Stripe live mode keys live ONLY in Secrets Manager (no `.env` anywhere)

## Application

- [ ] First Docker image pushed to ECR, ECS service rolled to it
- [ ] `/healthz` and `/readyz` returning 200 under the ALB
- [ ] Catalog endpoint responding from the prod URL
- [ ] Admin user account exists and password is rotated from seed default
- [ ] Initial product catalog populated (real catalog or `pnpm db:seed` for demo)

## Observability

- [ ] Sentry project receives errors from both API and web
- [ ] CloudWatch alarms wired to SNS → PagerDuty/Opsgenie/Slack
- [ ] On-call rotation set up
- [ ] Prometheus / CloudWatch metrics dashboard exists
- [ ] AuditLog table has rows (verify with one admin action)

## Security

- [ ] `pnpm audit --audit-level high` clean
- [ ] Trivy image scan clean (HIGH + CRITICAL)
- [ ] All `.env.example` files committed; no real `.env` in git
- [ ] [docs/security.md](security.md) reviewed; threat-model deltas captured
- [ ] OWASP Top 10 checklist (in security.md) reviewed against current code
- [ ] CSRF Origin check active on cookie endpoints
- [ ] Rate limiting confirmed (Redis keys appear under `rl:*`)

## Compliance / legal

- [ ] Privacy policy page published
- [ ] Terms of service page published
- [ ] Cookie consent banner shows (if targeting EU users)
- [ ] GDPR data-export + delete endpoints implemented (or scheduled)

## Performance

- [ ] `k6 run load-tests/smoke.js` passes against staging
- [ ] Lighthouse score ≥ 90 on landing + product detail
- [ ] Images served via CloudFront with `Cache-Control: immutable`
- [ ] `index.html` has `Cache-Control: no-cache`

## Disaster recovery

- [ ] DB restore from snapshot test performed end-to-end (run it!)
- [ ] [docs/runbooks/incident-response.md](runbooks/incident-response.md) read by every on-call
- [ ] [docs/runbooks/deploy.md](runbooks/deploy.md) ditto
- [ ] Backups proven to actually restore (untested backup = no backup)

## Go-live

- [ ] DNS TTL lowered to 60s before launch (lets you swap fast if needed)
- [ ] Status page online (statuspage.io, Atlassian, or self-hosted)
- [ ] Comms ready: launch tweet, customer email, FAQ
- [ ] Rollback plan documented (which tag → which command)
- [ ] First 24h on-call coverage scheduled

## Post-launch (within 1 week)

- [ ] DNS TTL raised back to 5 min
- [ ] Cost vs. estimate compared (act on overruns)
- [ ] First retrospective scheduled
- [ ] Incident-response runbook updated with any go-live lessons
