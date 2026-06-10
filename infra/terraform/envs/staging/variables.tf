variable "region" {
  type    = string
  default = "us-east-1"
}

variable "name" {
  type    = string
  default = "shop-staging"
}

# Your domain, managed in Route 53 in the same AWS account.
# E.g. zone "example.com", web_host "staging.example.com".
variable "route53_zone_id" {
  type        = string
  description = "Existing Route 53 hosted zone ID (created out-of-band)"
}

variable "web_host" {
  type        = string
  description = "Public hostname for the SPA (must be in the zone above)"
  default     = "staging.example.com"
}

variable "api_host" {
  type        = string
  description = "Public hostname for the API"
  default     = "api-staging.example.com"
}

variable "tags" {
  type = map(string)
  default = {
    Project   = "shopping-app"
    ManagedBy = "terraform"
  }
}
