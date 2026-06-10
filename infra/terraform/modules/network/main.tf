# Network module — VPC + subnets + NAT + security groups.
#
# Layout (one VPC, 2 AZs):
#   - 2 public subnets   (ALB lives here; egress to internet via IGW)
#   - 2 private subnets  (ECS tasks + RDS + Redis; egress via NAT)
#
# Cost note: NAT gateways are ~$32/month each + data transfer. For staging we
# default to single_nat=true (one NAT instead of two) to save ~$32/mo at the
# cost of zonal HA. Prod should set single_nat=false.

terraform {
  required_version = ">= 1.6.0"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 5.50" } }
}

data "aws_availability_zones" "available" { state = "available" }

locals {
  azs              = slice(data.aws_availability_zones.available.names, 0, 2)
  public_subnets   = [cidrsubnet(var.cidr, 4, 0), cidrsubnet(var.cidr, 4, 1)]
  private_subnets  = [cidrsubnet(var.cidr, 4, 2), cidrsubnet(var.cidr, 4, 3)]
  database_subnets = [cidrsubnet(var.cidr, 4, 4), cidrsubnet(var.cidr, 4, 5)]
}

# We use the upstream VPC module — battle-tested, handles routing tables,
# NAT, and tags correctly. ~80 lines of HCL replaces several hundred.
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.8"

  name = var.name
  cidr = var.cidr

  azs              = local.azs
  public_subnets   = local.public_subnets
  private_subnets  = local.private_subnets
  database_subnets = local.database_subnets

  # Single NAT in staging for cost; one-per-AZ in prod for resilience.
  enable_nat_gateway = true
  single_nat_gateway = var.single_nat
  one_nat_gateway_per_az = !var.single_nat

  enable_dns_hostnames = true
  enable_dns_support   = true

  # Flow logs into CloudWatch — invaluable for debugging packet-level issues.
  enable_flow_log                      = true
  create_flow_log_cloudwatch_log_group = true
  create_flow_log_cloudwatch_iam_role  = true
  flow_log_max_aggregation_interval    = 60

  tags = var.tags
}

# === Security groups =========================================================
# We define them up front and pass IDs around so service modules can grant
# minimum-necessary access without reaching into the VPC module.

resource "aws_security_group" "alb" {
  name        = "${var.name}-alb"
  description = "Public ALB"
  vpc_id      = module.vpc.vpc_id

  ingress {
    description = "HTTPS from anywhere"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "HTTP -> redirect to HTTPS"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = var.tags
}

resource "aws_security_group" "api" {
  name        = "${var.name}-api"
  description = "API ECS tasks"
  vpc_id      = module.vpc.vpc_id

  # Only ALB can reach the API. Don't open to the world or the VPC at large.
  ingress {
    description     = "From ALB"
    from_port       = 3001
    to_port         = 3001
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = var.tags
}

resource "aws_security_group" "db" {
  name        = "${var.name}-db"
  description = "RDS Postgres"
  vpc_id      = module.vpc.vpc_id

  ingress {
    description     = "From API"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.api.id]
  }
  tags = var.tags
}

resource "aws_security_group" "redis" {
  name        = "${var.name}-redis"
  description = "ElastiCache Redis"
  vpc_id      = module.vpc.vpc_id

  ingress {
    description     = "From API"
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.api.id]
  }
  tags = var.tags
}
