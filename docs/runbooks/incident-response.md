# Runbook: Incident Response

When a paging alert fires, these are the first 15 minutes.

## 1. Acknowledge

- Acknowledge the page in your alerting tool (PagerDuty / Opsgenie).
- Open `#incidents` Slack channel and post: `INC start | brief description`.

## 2. Assess scope

- Is the API up at all? `curl https://api.example.com/healthz`
- Is it serving traffic? CloudWatch ALB target health
- What's the error pattern? Sentry "Issues" → sort by **Frequency** in the last 1 hour

## 3. Common scenarios

### "Everything is 5xx"

- Check `/readyz` — is the DB or Redis flapping?
- RDS CloudWatch → CPU, connections, free storage
- ElastiCache → evictions, CPU
- Recent deploy? → Roll back per [deploy.md](./deploy.md)

### "Stripe webhooks failing"

- Check `WebhookEvent` table for rows without `processedAt` and the most recent error in Sentry.
- Stripe Dashboard → Developers → Webhooks → check last delivery status.
- Stripe retries for 3 days — fix forward instead of replaying manually if possible.

### "Auth blocking everyone out"

- Did `JWT_SECRET` change? Every existing access token is now invalid.
- Did Redis lose data? Refresh tokens evaporated; users will re-login. Annoying, not data loss.

### "Suspected breach"

- Rotate every secret (JWT_SECRET, Stripe keys, DB password, S3 keys).
- Force log out all users: `revokeAllRefreshTokens()` for affected accounts (or DELETE FROM Redis pattern `refresh:*`).
- Snapshot the AuditLog and CloudTrail before anything else.
- Engage security@ and legal.

## 4. Communicate

- Status page: degraded / outage status
- Slack: status updates every 15 min
- After resolution: write a brief incident timeline within 24h

## 5. Post-incident

- Run a blameless retro within 5 business days
- Capture action items: detection, mitigation, prevention
- Add new alerts for whatever we should have caught earlier
