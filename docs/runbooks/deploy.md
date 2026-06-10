# Runbook: Deploy

> Filled in fully in Phase 8 (Terraform + GitHub OIDC). This is the skeleton.

## Normal deploy (continuous)

1. Merge a PR to `main` after CI passes.
2. GitHub Actions builds, pushes images to ECR, and runs `terraform apply` for staging.
3. Manual approval in the workflow promotes to prod.
4. ECS rolling deploy with circuit breaker: failed health checks auto-roll back.

## Rollback

Two paths depending on what's broken:

- **Bad code, DB schema unchanged:** redeploy the previous image tag.
  ```bash
  aws ecs update-service --cluster shop-prod --service api --task-definition api:<previous>
  ```
- **Bad migration:** `prisma migrate resolve --rolled-back <name>` then deploy a hotfix migration. Backwards-compatible (expand/contract) migrations make this a non-event.

## On-call escalation

- **API 5xx > 1%** for 5 min → page primary on-call
- **Stripe webhook failures** → Slack alert; investigate within 1h (Stripe retries for 3 days)
- **DB CPU > 80%** sustained → review slow query log; consider read-replica failover
