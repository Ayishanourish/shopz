# ElastiCache Redis 7. Single primary in staging; primary + replica + automatic
# failover in prod (set num_cache_clusters=2).
#
# Cost: cache.t4g.micro is ~$15/month. Smaller than db.t4g.small but sized
# for cache hits + rate-limit counters, both small payloads.

terraform {
  required_version = ">= 1.6.0"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 5.50" } }
}

resource "aws_elasticache_subnet_group" "this" {
  name       = "${var.name}-redis"
  subnet_ids = var.subnet_ids
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id = var.name
  description          = "Redis for ${var.name}"

  engine         = "redis"
  engine_version = "7.1"
  node_type      = var.node_type
  num_cache_clusters = var.num_cache_clusters

  port                       = 6379
  parameter_group_name       = "default.redis7"
  subnet_group_name          = aws_elasticache_subnet_group.this.name
  security_group_ids         = [var.security_group_id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true

  automatic_failover_enabled = var.num_cache_clusters > 1
  multi_az_enabled           = var.num_cache_clusters > 1

  apply_immediately = false
  maintenance_window = "tue:04:00-tue:05:00"
  snapshot_retention_limit = var.snapshot_retention_days
  snapshot_window          = "03:00-04:00"

  tags = var.tags
}

# Connection URL goes to Secrets Manager. With transit encryption on, the URL
# uses rediss:// (TLS) — ioredis handles this automatically.
resource "aws_secretsmanager_secret" "redis_url" {
  name = "${var.name}/redis-url"
}

resource "aws_secretsmanager_secret_version" "redis_url" {
  secret_id     = aws_secretsmanager_secret.redis_url.id
  secret_string = "rediss://${aws_elasticache_replication_group.this.primary_endpoint_address}:6379"
}
