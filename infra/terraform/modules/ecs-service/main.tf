# Generic ECS Fargate service behind an ALB target group.
#
# Per service: task definition + service + target group + listener rule + IAM
# roles + CloudWatch log group + auto-scaling policies.
#
# The image is passed in by tag (commit SHA). On each deploy, the workflow
# pushes a new image and updates the task definition to point at it — ECS
# rolls the service forward with a circuit breaker that auto-rolls back if
# health checks fail.

terraform {
  required_version = ">= 1.6.0"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 5.50" } }
}

# CloudWatch log group for stdout/stderr. 30-day retention is a fine default;
# tune per env. Logs > 30 days should be exported to S3 + Athena if needed.
resource "aws_cloudwatch_log_group" "this" {
  name              = "/ecs/${var.name}"
  retention_in_days = 30
  tags              = var.tags
}

# === IAM ====================================================================
# Two roles per service, by AWS convention:
#   - execution role: pulls the image from ECR + reads secrets at startup
#   - task role:      what the running app uses to call AWS APIs (S3, SES, etc.)

data "aws_iam_policy_document" "ecs_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "execution" {
  name               = "${var.name}-execution"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

resource "aws_iam_role_policy_attachment" "execution_managed" {
  role       = aws_iam_role.execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

# Allow the execution role to read every secret listed in secret_arns.
data "aws_iam_policy_document" "execution_secrets" {
  count = length(var.secret_arns) == 0 ? 0 : 1
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = values(var.secret_arns)
  }
  dynamic "statement" {
    for_each = var.kms_key_arn == null ? [] : [1]
    content {
      actions   = ["kms:Decrypt"]
      resources = [var.kms_key_arn]
    }
  }
}

resource "aws_iam_role_policy" "execution_secrets" {
  count  = length(var.secret_arns) == 0 ? 0 : 1
  name   = "${var.name}-execution-secrets"
  role   = aws_iam_role.execution.id
  policy = data.aws_iam_policy_document.execution_secrets[0].json
}

resource "aws_iam_role" "task" {
  name               = "${var.name}-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume.json
}

# Permissions for the running app — least-privilege S3 + SES access.
data "aws_iam_policy_document" "task_app" {
  statement {
    sid = "S3Images"
    actions = [
      "s3:PutObject", "s3:GetObject", "s3:DeleteObject", "s3:ListBucket",
    ]
    resources = compact([
      var.images_bucket_arn,
      var.images_bucket_arn == null ? null : "${var.images_bucket_arn}/*",
    ])
  }
  statement {
    sid       = "SES"
    actions   = ["ses:SendEmail", "ses:SendRawEmail"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "task_app" {
  name   = "${var.name}-task-app"
  role   = aws_iam_role.task.id
  policy = data.aws_iam_policy_document.task_app.json
}

# === Task definition ========================================================
locals {
  # Build the `secrets` block: each entry maps an env var name to a Secrets
  # Manager ARN. ECS injects it at task start, so the running app reads it
  # via process.env like any other variable.
  task_secrets = [for k, arn in var.secret_arns : { name = upper(replace(k, "-", "_")), valueFrom = arn }]
  task_env     = [for k, v in var.environment : { name = k, value = v }]
}

resource "aws_ecs_task_definition" "this" {
  family                   = var.name
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = var.cpu
  memory                   = var.memory

  execution_role_arn = aws_iam_role.execution.arn
  task_role_arn      = aws_iam_role.task.arn

  container_definitions = jsonencode([{
    name      = "app"
    image     = "${var.image_repository_url}:${var.image_tag}"
    essential = true
    portMappings = [{
      containerPort = var.container_port
      protocol      = "tcp"
    }]
    environment = local.task_env
    secrets     = local.task_secrets

    # Health check inside the container — different from ALB health check.
    # This catches a "running but broken" task before traffic ever reaches it.
    healthCheck = {
      command     = ["CMD-SHELL", "wget -qO- http://localhost:${var.container_port}${var.health_path} >/dev/null || exit 1"]
      interval    = 30
      timeout     = 5
      retries     = 3
      startPeriod = 15
    }

    logConfiguration = {
      logDriver = "awslogs"
      options = {
        awslogs-group         = aws_cloudwatch_log_group.this.name
        awslogs-region        = var.region
        awslogs-stream-prefix = "ecs"
      }
    }
  }])
}

# === Target group + listener rule ===========================================
resource "aws_lb_target_group" "this" {
  name        = "${var.name}-tg"
  port        = var.container_port
  protocol    = "HTTP"
  target_type = "ip"
  vpc_id      = var.vpc_id

  health_check {
    path                = var.health_path
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  # 30s deregistration delay lets in-flight requests finish during deploys.
  deregistration_delay = 30
}

resource "aws_lb_listener_rule" "this" {
  listener_arn = var.https_listener_arn
  priority     = var.listener_priority

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.this.arn
  }

  condition {
    path_pattern { values = var.path_patterns }
  }
}

# === Service ================================================================
resource "aws_ecs_service" "this" {
  name             = var.name
  cluster          = var.cluster_id
  task_definition  = aws_ecs_task_definition.this.arn
  desired_count    = var.desired_count
  launch_type      = "FARGATE"
  platform_version = "LATEST"

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [var.security_group_id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.this.arn
    container_name   = "app"
    container_port   = var.container_port
  }

  # Circuit breaker: if N tasks in a row fail to come healthy, auto-roll back
  # to the previous task definition. Saves a 3am page during a bad deploy.
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200

  # Required to let ECS hand the load-balancer time to register new tasks.
  health_check_grace_period_seconds = 30

  enable_execute_command = var.enable_exec # `aws ecs execute-command` shell access

  # We let the CI/CD pipeline update the task definition. Don't fight Terraform
  # on every deploy — ignore the field after initial create.
  lifecycle {
    ignore_changes = [task_definition, desired_count]
  }

  tags = var.tags
}

# === Auto scaling ===========================================================
resource "aws_appautoscaling_target" "this" {
  service_namespace  = "ecs"
  resource_id        = "service/${var.cluster_name}/${aws_ecs_service.this.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  min_capacity       = var.min_count
  max_capacity       = var.max_count
}

resource "aws_appautoscaling_policy" "cpu" {
  name               = "${var.name}-cpu"
  service_namespace  = aws_appautoscaling_target.this.service_namespace
  scalable_dimension = aws_appautoscaling_target.this.scalable_dimension
  resource_id        = aws_appautoscaling_target.this.resource_id
  policy_type        = "TargetTrackingScaling"

  target_tracking_scaling_policy_configuration {
    target_value       = 60.0
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
    scale_in_cooldown  = 300
    scale_out_cooldown = 60
  }
}

# === CloudWatch alarms ======================================================
resource "aws_cloudwatch_metric_alarm" "high_5xx" {
  alarm_name          = "${var.name}-5xx"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "HTTPCode_Target_5XX_Count"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 5
  alarm_description   = "5xx rate above threshold from ${var.name}"
  treat_missing_data  = "notBreaching"
  dimensions = {
    LoadBalancer = var.alb_arn_suffix
    TargetGroup  = aws_lb_target_group.this.arn_suffix
  }
  alarm_actions = var.alarm_sns_topic_arn == null ? [] : [var.alarm_sns_topic_arn]
}

resource "aws_cloudwatch_metric_alarm" "high_p95" {
  alarm_name          = "${var.name}-p95-latency"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "TargetResponseTime"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  extended_statistic  = "p95"
  threshold           = 1.0 # 1 second p95
  alarm_description   = "p95 latency over 1s for ${var.name}"
  treat_missing_data  = "notBreaching"
  dimensions = {
    LoadBalancer = var.alb_arn_suffix
    TargetGroup  = aws_lb_target_group.this.arn_suffix
  }
  alarm_actions = var.alarm_sns_topic_arn == null ? [] : [var.alarm_sns_topic_arn]
}
