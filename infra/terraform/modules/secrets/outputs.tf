output "kms_key_arn" {
  value = aws_kms_key.this.arn
}

# Map of { logical_name = secret_arn } so the ECS service can iterate and wire envs.
output "secret_arns" {
  value = { for k, v in aws_secretsmanager_secret.app : k => v.arn }
}
