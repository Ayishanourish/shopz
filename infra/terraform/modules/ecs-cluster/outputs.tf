output "cluster_id"           { value = aws_ecs_cluster.this.id }
output "cluster_arn"          { value = aws_ecs_cluster.this.arn }
output "alb_arn"              { value = aws_lb.this.arn }
output "alb_dns_name"         { value = aws_lb.this.dns_name }
output "alb_zone_id"          { value = aws_lb.this.zone_id }
output "https_listener_arn"   { value = aws_lb_listener.https.arn }
output "api_repository_url"   { value = aws_ecr_repository.api.repository_url }
output "api_repository_arn"   { value = aws_ecr_repository.api.arn }
