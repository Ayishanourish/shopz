# Bootstrap

Run this **ONCE PER AWS ACCOUNT**, before any environment can be applied. It
creates the things that every other Terraform run depends on:

- **S3 bucket** — stores remote state (versioned, encrypted, blocked from public).
- **DynamoDB table** — locks state during `apply` so two engineers can't race.
- **GitHub OIDC provider + IAM role** — lets GitHub Actions assume an AWS role
  WITHOUT long-lived access keys (no `AWS_ACCESS_KEY_ID` secret in the repo).

State lives in this same bucket once it's created. The state for the bootstrap
itself is **local** — chicken-and-egg.

## Run

```bash
cd infra/terraform/bootstrap

# Pick AWS region and account profile (defaults work for one-account setups)
export AWS_PROFILE=your-aws-profile
export AWS_REGION=us-east-1

terraform init
terraform plan -var "github_org=YOUR_GH_ORG" -var "github_repo=shopping-app"
terraform apply -var "github_org=YOUR_GH_ORG" -var "github_repo=shopping-app"
```

After `apply`, copy the printed outputs into `envs/staging/backend.tf` (already
templated below) and into `.github/workflows/deploy.yml` (the IAM role ARN).

## Costs

Bootstrap resources are essentially free:

- S3 bucket: pennies/month
- DynamoDB pay-per-request: zero unless you `terraform apply` constantly
- IAM: free
