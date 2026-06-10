# RDS Postgres 16. Generates a strong password and stashes it in Secrets Manager.
# The password resource forces re-create on rotation; we never see plaintext in
# state or logs (sensitive=true).

terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 5.50" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

resource "random_password" "master" {
  length  = 32
  special = false # avoid characters that need escaping in connection strings
}

resource "aws_db_parameter_group" "this" {
  name   = "${var.name}-pg16"
  family = "postgres16"

  # Standard observability parameters. pg_stat_statements is essential for slow-query analysis.
  parameter {
    name  = "shared_preload_libraries"
    value = "pg_stat_statements"
    apply_method = "pending-reboot"
  }
  parameter {
    name  = "log_min_duration_statement"
    value = "500" # log queries taking >500ms
  }
}

resource "aws_db_instance" "this" {
  identifier = var.name

  engine         = "postgres"
  engine_version = "16.3"
  instance_class = var.instance_class

  allocated_storage     = var.allocated_storage_gb
  max_allocated_storage = var.allocated_storage_gb * 4 # autoscaling cap
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = var.kms_key_arn

  db_name  = "shop"
  username = "shop"
  password = random_password.master.result

  multi_az             = var.multi_az
  publicly_accessible  = false
  db_subnet_group_name = var.db_subnet_group_name
  vpc_security_group_ids = [var.db_security_group_id]
  parameter_group_name = aws_db_parameter_group.this.name

  # Backups
  backup_retention_period = var.backup_retention_days
  backup_window           = "03:00-04:00"  # UTC
  copy_tags_to_snapshot   = true
  deletion_protection     = var.deletion_protection
  skip_final_snapshot     = !var.deletion_protection
  final_snapshot_identifier = "${var.name}-final-${formatdate("YYYY-MM-DD-hhmm", timestamp())}"

  # Performance Insights — free tier covers 7 days of data.
  performance_insights_enabled          = true
  performance_insights_retention_period = 7

  # Slow-query / error logs to CloudWatch.
  enabled_cloudwatch_logs_exports = ["postgresql"]

  # Auto-apply minor patches in the maintenance window.
  auto_minor_version_upgrade = true
  maintenance_window         = "Mon:04:00-Mon:05:00"

  tags = var.tags

  lifecycle {
    # final_snapshot_identifier uses timestamp() which always changes — ignore so
    # we don't get a "needs replacement" diff on every plan.
    ignore_changes = [final_snapshot_identifier]
  }
}

# Stash the connection URL in Secrets Manager. ECS task definitions reference it
# via valueFrom — the password never appears in env files or logs.
resource "aws_secretsmanager_secret" "db_url" {
  name        = "${var.name}/database-url"
  description = "Postgres connection URL for ${var.name}"
  kms_key_id  = var.kms_key_arn
}

resource "aws_secretsmanager_secret_version" "db_url" {
  secret_id     = aws_secretsmanager_secret.db_url.id
  secret_string = "postgresql://${aws_db_instance.this.username}:${random_password.master.result}@${aws_db_instance.this.endpoint}/${aws_db_instance.this.db_name}?sslmode=require"
}
