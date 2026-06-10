variable "name" {
  type = string
}

variable "secret_keys" {
  description = "Logical names for app secrets (creates one Secrets Manager entry per name)"
  type        = list(string)
  default = [
    "jwt-secret",
    "stripe-secret-key",
    "stripe-webhook-secret",
    "smtp-pass",
    "sentry-dsn",
  ]
}

variable "tags" {
  type    = map(string)
  default = {}
}
