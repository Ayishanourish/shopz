output "vpc_id"             { value = module.vpc.vpc_id }
output "public_subnet_ids"  { value = module.vpc.public_subnets }
output "private_subnet_ids" { value = module.vpc.private_subnets }
output "database_subnet_ids" { value = module.vpc.database_subnets }
output "database_subnet_group_name" { value = module.vpc.database_subnet_group_name }

output "alb_security_group_id"   { value = aws_security_group.alb.id }
output "api_security_group_id"   { value = aws_security_group.api.id }
output "db_security_group_id"    { value = aws_security_group.db.id }
output "redis_security_group_id" { value = aws_security_group.redis.id }
