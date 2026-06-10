terraform {
  required_version = ">= 1.6.0"
  backend "s3" {
    bucket         = "shopping-app-tfstate"
    key            = "envs/prod/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "shopping-app-tflock"
    encrypt        = true
  }
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 5.50" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

provider "aws" {
  region = var.region
  default_tags { tags = merge(var.tags, { Env = "prod" }) }
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags { tags = merge(var.tags, { Env = "prod" }) }
}
