# App-level secrets (JWT secret, Stripe keys, SES creds). Each one is a separate
# Secrets Manager entry so we can rotate them independently and grant
# least-privilege IAM access.
#
# We don't seed real values from Terraform. The plan is:
#   1. Terraform creates the EMPTY secret (placeholder).
#   2. Engineer puts the real value into the secret via:
#        aws secretsmanager put-secret-value --secret-id ... --secret-string '...'
#   3. ECS task definition references the ARN; tasks pull at start.
# This way real secrets never appear in tfvars or state files.

terraform {
  required_version = ">= 1.6.0"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 5.50" } }
}

resource "aws_kms_key" "this" {
  description             = "KMS key for ${var.name} secrets"
  deletion_window_in_days = 30
  enable_key_rotation     = true
  tags                    = var.tags
}

resource "aws_kms_alias" "this" {
  name          = "alias/${var.name}-secrets"
  target_key_id = aws_kms_key.this.id
}

# Map from logical name -> secret. Outputs ARN map so the ECS service can
# wire each one as an env var via valueFrom.
resource "aws_secretsmanager_secret" "app" {
  for_each   = toset(var.secret_keys)
  name       = "${var.name}/${each.key}"
  kms_key_id = aws_kms_key.this.arn
  tags       = var.tags
}

# Create the secret as an EMPTY string. Terraform never holds real values.
# The version gets replaced out-of-band; we ignore changes to avoid drift on plan.
resource "aws_secretsmanager_secret_version" "placeholder" {
  for_each      = aws_secretsmanager_secret.app
  secret_id     = each.value.id
  secret_string = "PLACEHOLDER-replace-via-aws-cli"

  lifecycle {
    ignore_changes = [secret_string]
  }
}
