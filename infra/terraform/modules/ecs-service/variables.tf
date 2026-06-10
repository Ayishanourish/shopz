variable "name"                  { type = string }
variable "region"                { type = string }
variable "cluster_id"            { type = string }
variable "cluster_name"          { type = string }
variable "vpc_id"                { type = string }
variable "private_subnet_ids"    { type = list(string) }
variable "security_group_id"     { type = string }
variable "https_listener_arn"    { type = string }
variable "alb_arn_suffix"        { type = string }

variable "image_repository_url"  { type = string }
variable "image_tag" {
  description = "Defaults to 'placeholder' for the initial Terraform run; CI updates this on every deploy."
  type        = string
  default     = "placeholder"
}

# Fargate CPU/memory must be from the supported pairings — 256/512, 512/1024, etc.
variable "cpu" {
  type    = number
  default = 512
}
variable "memory" {
  type    = number
  default = 1024
}

variable "container_port" {
  type    = number
  default = 3001
}
variable "health_path" {
  type    = string
  default = "/readyz"
}
variable "path_patterns" {
  type    = list(string)
  default = ["/api/*"]
}
variable "listener_priority" {
  type    = number
  default = 100
}

variable "desired_count" {
  type    = number
  default = 1
}
variable "min_count" {
  type    = number
  default = 1
}
variable "max_count" {
  type    = number
  default = 4
}

variable "environment" {
  description = "Plain env vars (non-secrets)"
  type        = map(string)
  default     = {}
}

variable "secret_arns" {
  description = "Map of UPPER_SNAKE env var -> Secrets Manager ARN"
  type        = map(string)
  default     = {}
}

variable "kms_key_arn" {
  description = "KMS key used to encrypt secrets — granted Decrypt to execution role"
  type        = string
  default     = null
}

variable "images_bucket_arn" {
  description = "S3 bucket the running task can read/write (product images)"
  type        = string
  default     = null
}

variable "enable_exec" {
  description = "Allow `aws ecs execute-command` shell access — handy for staging, disable in prod"
  type        = bool
  default     = false
}

variable "alarm_sns_topic_arn" {
  description = "Optional SNS topic for CloudWatch alarm notifications"
  type        = string
  default     = null
}

variable "tags" {
  type    = map(string)
  default = {}
}
