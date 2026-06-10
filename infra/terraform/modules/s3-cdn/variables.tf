variable "name" {
  type = string
}

variable "aliases" {
  description = "Domain aliases (e.g. ['app.example.com'])"
  type        = list(string)
  default     = []
}

variable "acm_certificate_arn" {
  description = "Must be in us-east-1 — CloudFront requirement"
  type        = string
}

variable "alb_domain_name" {
  description = "Origin DNS for the /api/* behavior"
  type        = string
}

variable "allowed_upload_origins" {
  description = "CORS origins for direct S3 uploads (admin image upload)"
  type        = list(string)
  default     = []
}

variable "web_acl_id" {
  description = "Optional WAF ACL ARN — defense in front of CloudFront"
  type        = string
  default     = null
}

variable "tags" {
  type    = map(string)
  default = {}
}
