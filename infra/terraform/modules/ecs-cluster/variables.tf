variable "name"                  { type = string }
variable "public_subnet_ids"     { type = list(string) }
variable "alb_security_group_id" { type = string }
variable "acm_certificate_arn"   { type = string }

variable "web_acl_arn" {
  description = "Optional WAF web ACL — attaches to the ALB if non-null"
  type        = string
  default     = null
}

variable "access_logs_bucket" {
  description = "S3 bucket for ALB access logs. null = disable."
  type        = string
  default     = null
}

variable "tags" {
  type    = map(string)
  default = {}
}
