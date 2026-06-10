# AWS Architecture

Production deployment topology. Same modules used in staging — only sizing
and replica counts differ.

## Diagram

```mermaid
graph TD
    user["Browser"] -->|HTTPS| cf
    cf["CloudFront<br/>(WAF, edge cache)"]
    cf -->|/*| s3web[S3: web bucket<br/>SPA static files]
    cf -->|/images/*| s3img[S3: images bucket<br/>product photos]
    cf -->|/api/*| alb["ALB (HTTPS)<br/>WAFv2 attached"]

    subgraph "VPC (10.20.0.0/16)"
      direction TB
      subgraph "Public subnets (2 AZs)"
        alb
        nat["NAT GW (× AZs)"]
      end
      subgraph "Private subnets (2 AZs)"
        ecs["ECS Fargate tasks<br/>shop-prod-api"]
      end
      subgraph "Database subnets (2 AZs)"
        rds[(RDS Postgres<br/>Multi-AZ)]
        redis[(ElastiCache Redis<br/>primary + replica)]
      end
    end

    alb --> ecs
    ecs --> rds
    ecs --> redis
    ecs --> nat
    ecs -.->|presigned PUT| s3img
    ecs --> ses[("SES<br/>email")]
    ecs --> sm[("Secrets Manager<br/>JWT, Stripe, ...")]
    ecs --> cwl[("CloudWatch Logs")]

    stripe["Stripe Webhook"] -->|HTTPS| cf
    cf -->|/api/webhooks/stripe| alb
```

## Resource summary

| Component              | Service                             | Notes                                                       |
| ---------------------- | ----------------------------------- | ----------------------------------------------------------- |
| **Edge**               | CloudFront + WAFv2                  | TLS termination, edge cache, geo routing                    |
| **DNS**                | Route 53                            | A-alias records for web + api hostnames                     |
| **TLS**                | ACM                                 | Two certs: regional (ALB) and us-east-1 (CloudFront)        |
| **Static SPA**         | S3 + CloudFront                     | Hashed asset filenames → immutable cache                    |
| **Product images**     | S3 + CloudFront                     | Versioned bucket, lifecycle to IA after 30 days             |
| **App load balancer**  | ALB + WAFv2                         | HTTP→HTTPS redirect, drop invalid headers                   |
| **Compute**            | ECS Fargate                         | 2 tasks min, autoscale to 10 on CPU                         |
| **Container registry** | ECR                                 | Image scanning, lifecycle keeps last 30                     |
| **Database**           | RDS Postgres 16                     | Multi-AZ, daily backups, 30-day retention, PITR             |
| **Cache / Redis**      | ElastiCache Redis 7                 | Primary + replica, automatic failover, encrypted in transit |
| **Email**              | SES                                 | SMTP for transactional mail; DKIM verified domain           |
| **Secrets**            | Secrets Manager + KMS               | One entry per secret, rotatable independently               |
| **Logs**               | CloudWatch Logs                     | 30-day retention per service                                |
| **Metrics**            | CloudWatch + ECS Container Insights | RED via Prometheus also scraped                             |
| **Alarms**             | CloudWatch → SNS                    | 5xx rate, p95 latency, RDS health                           |
| **CI auth**            | GitHub OIDC                         | No long-lived access keys                                   |

## Cost estimate (rough, on-demand pricing, us-east-1)

| Resource                                 | Staging   | Prod      |
| ---------------------------------------- | --------- | --------- |
| NAT Gateway(s)                           | $33 (1)   | $66 (2)   |
| RDS db.t4g.small / medium                | $24       | $98       |
| RDS storage (gp3, 20-50 GB)              | $3        | $7        |
| RDS backups (retention storage)          | ~$2       | ~$10      |
| ElastiCache cache.t4g.micro / small (×2) | $12       | $44       |
| ALB                                      | $18       | $18       |
| Fargate (1–2 tasks idle)                 | ~$15      | ~$30      |
| ECR storage                              | $1        | $2        |
| CloudFront (1M req/mo, light)            | $1        | $5        |
| S3 (storage + requests)                  | $1        | $3        |
| Secrets Manager (7 secrets)              | $3        | $3        |
| KMS (1 key)                              | $1        | $1        |
| CloudWatch logs + metrics                | $5        | $20       |
| Route 53 hosted zone                     | $0.50     | $0.50     |
| **Total / month (idle)**                 | **~$120** | **~$310** |

Traffic-driven costs scale on top of this — chiefly CloudFront egress and SES email.

## Deploy flow

```
PR opened ──► terraform plan ──► comment on PR
push main ──► build image ──► push ECR ──► sync SPA to S3 ──► invalidate CDN ──► ECS deploy ──► smoke
tag v* ────► [manual approval] ──► same as above against prod
```

## Out of scope (intentional, in this phase)

- Multi-region — single region is fine until you hit either compliance or latency requirements
- Read replica for RDS — add when query load justifies it; same module + a `count`
- Aurora migration — Aurora is faster + auto-scales storage but ~$50/mo minimum extra
- CDN failover — CloudFront origin failover to a static "we'll be right back" S3 page is a 30-line addition when needed

## Operational caveats

- **First `terraform apply`** creates the ECS service with `image_tag = "placeholder"`. The service won't be healthy until CI pushes a real image and updates the task definition. Run the deploy workflow once after `apply` to get a real container running.
- **Secrets are blank** after bootstrap. Use `aws secretsmanager put-secret-value --secret-id shop-prod/jwt-secret --secret-string "$(openssl rand -base64 48)"` for each one before first deploy.
- **SES sandbox** — new accounts can only send to verified addresses. Request production access from the SES console.
- **ACM cert validation** can take up to 30 min for the DNS records to propagate.
