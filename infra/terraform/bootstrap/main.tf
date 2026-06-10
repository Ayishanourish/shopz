terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.50" }
  }
  # No backend block here — bootstrap uses LOCAL state. The whole point of
  # bootstrap is to create the resources that future remote state lives in.
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project   = "shopping-app"
      ManagedBy = "terraform"
      Stage     = "bootstrap"
    }
  }
}

# === S3 bucket for Terraform state ==========================================
# Versioning ON so a botched plan can be rolled back. Encryption ON because
# state files contain secrets (DB passwords, JWT secret, etc.).
resource "aws_s3_bucket" "tf_state" {
  bucket = var.state_bucket_name
}

resource "aws_s3_bucket_versioning" "tf_state" {
  bucket = aws_s3_bucket.tf_state.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "tf_state" {
  bucket = aws_s3_bucket.tf_state.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}

# Block all public access. State should NEVER be public.
resource "aws_s3_bucket_public_access_block" "tf_state" {
  bucket                  = aws_s3_bucket.tf_state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# === DynamoDB lock table ====================================================
# Terraform writes a row here at the start of `apply` and deletes it at the end.
# A second engineer running `apply` simultaneously gets a clear lock error
# instead of corrupting state.
resource "aws_dynamodb_table" "tf_lock" {
  name         = var.lock_table_name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "LockID"
  attribute {
    name = "LockID"
    type = "S"
  }
  point_in_time_recovery { enabled = true }
}

# === GitHub OIDC provider ===================================================
# OIDC = OpenID Connect. AWS trusts GitHub's signed tokens, so workflows can
# assume an IAM role without us ever issuing or rotating access keys.
data "tls_certificate" "github" {
  url = "https://token.actions.githubusercontent.com"
}

resource "aws_iam_openid_connect_provider" "github" {
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = [data.tls_certificate.github.certificates[0].sha1_fingerprint]
}

# Trust policy: only workflows in this specific repo (and only on `main` or tags)
# can assume the role. Locks down to the smallest blast radius.
data "aws_iam_policy_document" "github_actions_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringLike"
      variable = "token.actions.githubusercontent.com:sub"
      values = [
        "repo:${var.github_org}/${var.github_repo}:ref:refs/heads/main",
        "repo:${var.github_org}/${var.github_repo}:ref:refs/tags/v*",
        "repo:${var.github_org}/${var.github_repo}:pull_request",
      ]
    }
  }
}

resource "aws_iam_role" "github_actions" {
  name               = "github-actions-${var.github_repo}"
  assume_role_policy = data.aws_iam_policy_document.github_actions_trust.json
}

# Permissions: broad here for simplicity. In production split into
# plan-only (read) and apply (read+write) roles, with PR plans restricted.
resource "aws_iam_role_policy_attachment" "github_actions_admin" {
  role       = aws_iam_role.github_actions.name
  policy_arn = "arn:aws:iam::aws:policy/AdministratorAccess"
}

# === Outputs ================================================================
output "state_bucket"      { value = aws_s3_bucket.tf_state.id }
output "lock_table"        { value = aws_dynamodb_table.tf_lock.id }
output "github_role_arn"   { value = aws_iam_role.github_actions.arn }
output "region"            { value = var.region }
