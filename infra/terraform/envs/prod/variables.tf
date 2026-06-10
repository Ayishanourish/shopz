variable "region" {
  type    = string
  default = "us-east-1"
}

variable "name" {
  type    = string
  default = "shop-prod"
}

variable "route53_zone_id" {
  type        = string
  description = "Route 53 hosted zone ID"
}

variable "web_host" {
  type    = string
  default = "app.example.com"
}

variable "api_host" {
  type    = string
  default = "api.example.com"
}

variable "tags" {
  type = map(string)
  default = {
    Project   = "shopping-app"
    ManagedBy = "terraform"
  }
}
