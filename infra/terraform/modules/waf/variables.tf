variable "name" {
  type = string
}

# REGIONAL for ALB; CLOUDFRONT for CDN (must run in us-east-1)
variable "scope" {
  type    = string
  default = "REGIONAL"
}

variable "rate_limit" {
  type    = number
  default = 2000
}

variable "tags" {
  type    = map(string)
  default = {}
}
