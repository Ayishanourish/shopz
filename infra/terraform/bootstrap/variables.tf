variable "region" {
  type    = string
  default = "us-east-1"
}

variable "state_bucket_name" {
  description = "Globally unique S3 bucket name for Terraform state"
  type        = string
  default     = "shopping-app-tfstate"
}

variable "lock_table_name" {
  type    = string
  default = "shopping-app-tflock"
}

variable "github_org" {
  description = "GitHub organization or user that owns the repo"
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name (without org)"
  type        = string
  default     = "shopping-app"
}
