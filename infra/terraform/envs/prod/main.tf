# Production environment. Same module composition as staging but with:
#   - Multi-AZ everywhere
#   - 2 NAT gateways (one per AZ)
#   - Larger DB + Redis instance, replica for failover
#   - Higher ECS task count + deletion protection
#   - SNS alarm topic that pages on-call
#
# Expected cost: roughly $250-400/month idle, scales with traffic.

locals {
  name = var.name
  tags = merge(var.tags, { Env = "prod" })
}

# SNS topic for alarms. Subscribe your PagerDuty / Opsgenie integration to it.
resource "aws_sns_topic" "alarms" {
  name = "${local.name}-alarms"
  tags = local.tags
}

module "network" {
  source     = "../../modules/network"
  name       = local.name
  cidr       = "10.20.0.0/16"
  single_nat = false   # one NAT per AZ for resilience
  tags       = local.tags
}

module "secrets" {
  source = "../../modules/secrets"
  name   = local.name
  tags   = local.tags
}

module "rds" {
  source                = "../../modules/rds"
  name                  = local.name
  instance_class        = "db.t4g.medium"
  allocated_storage_gb  = 50
  multi_az              = true
  backup_retention_days = 30
  deletion_protection   = true

  db_subnet_group_name = module.network.database_subnet_group_name
  db_security_group_id = module.network.db_security_group_id
  kms_key_arn          = module.secrets.kms_key_arn
  tags                 = local.tags
}

module "redis" {
  source             = "../../modules/elasticache"
  name               = local.name
  subnet_ids         = module.network.private_subnet_ids
  security_group_id  = module.network.redis_security_group_id
  node_type          = "cache.t4g.small"
  num_cache_clusters = 2   # primary + replica with automatic failover
  snapshot_retention_days = 7
  tags               = local.tags
}

resource "aws_acm_certificate" "edge" {
  provider                  = aws.us_east_1
  domain_name               = var.web_host
  subject_alternative_names = [var.api_host]
  validation_method         = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_route53_record" "cert_validation" {
  provider = aws.us_east_1
  for_each = {
    for dvo in aws_acm_certificate.edge.domain_validation_options : dvo.domain_name => {
      name = dvo.resource_record_name, record = dvo.resource_record_value, type = dvo.resource_record_type
    }
  }
  zone_id = var.route53_zone_id
  name    = each.value.name
  type    = each.value.type
  records = [each.value.record]
  ttl     = 60
}

resource "aws_acm_certificate_validation" "edge" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.edge.arn
  validation_record_fqdns = [for r in aws_route53_record.cert_validation : r.fqdn]
}

resource "aws_acm_certificate" "alb" {
  domain_name       = var.api_host
  validation_method = "DNS"
  lifecycle { create_before_destroy = true }
}

resource "aws_route53_record" "alb_cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.alb.domain_validation_options : dvo.domain_name => {
      name = dvo.resource_record_name, record = dvo.resource_record_value, type = dvo.resource_record_type
    }
  }
  zone_id = var.route53_zone_id
  name    = each.value.name
  type    = each.value.type
  records = [each.value.record]
  ttl     = 60
}

resource "aws_acm_certificate_validation" "alb" {
  certificate_arn         = aws_acm_certificate.alb.arn
  validation_record_fqdns = [for r in aws_route53_record.alb_cert_validation : r.fqdn]
}

module "waf_regional" {
  source = "../../modules/waf"
  name   = "${local.name}-alb"
  scope  = "REGIONAL"
  tags   = local.tags
}

module "ecs_cluster" {
  source                = "../../modules/ecs-cluster"
  name                  = local.name
  public_subnet_ids     = module.network.public_subnet_ids
  alb_security_group_id = module.network.alb_security_group_id
  acm_certificate_arn   = aws_acm_certificate_validation.alb.certificate_arn
  web_acl_arn           = module.waf_regional.arn
  tags                  = local.tags
}

module "s3_cdn" {
  source                 = "../../modules/s3-cdn"
  name                   = local.name
  aliases                = [var.web_host]
  acm_certificate_arn    = aws_acm_certificate_validation.edge.certificate_arn
  alb_domain_name        = module.ecs_cluster.alb_dns_name
  allowed_upload_origins = ["https://${var.web_host}"]
  tags                   = local.tags
}

resource "aws_route53_record" "web" {
  zone_id = var.route53_zone_id
  name    = var.web_host
  type    = "A"
  alias {
    name                   = module.s3_cdn.distribution_domain
    zone_id                = "Z2FDTNDATAQYW2"
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "api" {
  zone_id = var.route53_zone_id
  name    = var.api_host
  type    = "A"
  alias {
    name                   = module.ecs_cluster.alb_dns_name
    zone_id                = module.ecs_cluster.alb_zone_id
    evaluate_target_health = true
  }
}

module "api" {
  source                = "../../modules/ecs-service"
  name                  = "${local.name}-api"
  region                = var.region
  cluster_id            = module.ecs_cluster.cluster_id
  cluster_name          = module.ecs_cluster.cluster_id
  vpc_id                = module.network.vpc_id
  private_subnet_ids    = module.network.private_subnet_ids
  security_group_id     = module.network.api_security_group_id
  https_listener_arn    = module.ecs_cluster.https_listener_arn
  alb_arn_suffix        = module.ecs_cluster.alb_arn

  image_repository_url  = module.ecs_cluster.api_repository_url
  image_tag             = "placeholder"

  cpu               = 1024
  memory            = 2048
  desired_count     = 2
  min_count         = 2
  max_count         = 10

  environment = {
    NODE_ENV         = "production"
    PORT             = "3001"
    LOG_LEVEL        = "info"
    APP_URL          = "https://${var.web_host}"
    API_PUBLIC_URL   = "https://${var.api_host}"
    CORS_ORIGINS     = "https://${var.web_host}"
    S3_REGION        = var.region
    S3_BUCKET        = module.s3_cdn.images_bucket
    SMTP_HOST        = "email-smtp.${var.region}.amazonaws.com"
    SMTP_PORT        = "587"
    EMAIL_FROM       = "Shopping App <no-reply@${var.web_host}>"
    METRICS_ENABLED  = "true"
  }

  secret_arns = {
    DATABASE_URL          = module.rds.database_url_secret_arn
    REDIS_URL             = module.redis.redis_url_secret_arn
    JWT_SECRET            = module.secrets.secret_arns["jwt-secret"]
    STRIPE_SECRET_KEY     = module.secrets.secret_arns["stripe-secret-key"]
    STRIPE_WEBHOOK_SECRET = module.secrets.secret_arns["stripe-webhook-secret"]
    SMTP_PASS             = module.secrets.secret_arns["smtp-pass"]
    SENTRY_DSN            = module.secrets.secret_arns["sentry-dsn"]
  }

  kms_key_arn         = module.secrets.kms_key_arn
  images_bucket_arn   = module.s3_cdn.images_bucket_arn
  alarm_sns_topic_arn = aws_sns_topic.alarms.arn
  enable_exec         = false  # turn off shell access in prod

  tags = local.tags
}

output "web_url"  { value = "https://${var.web_host}" }
output "api_url"  { value = "https://${var.api_host}" }
output "api_ecr"  { value = module.ecs_cluster.api_repository_url }
output "web_bucket" { value = module.s3_cdn.web_bucket }
output "cloudfront_distribution" { value = module.s3_cdn.distribution_id }
output "alarm_topic_arn" { value = aws_sns_topic.alarms.arn }
