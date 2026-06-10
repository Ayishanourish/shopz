terraform {
  required_version = ">= 1.6.0"

  # Remote state in the bucket created by bootstrap/. Each env keeps its own
  # state file via the `key` — staging never sees prod's state.
  backend "s3" {
    bucket         = "shopping-app-tfstate"
    key            = "envs/staging/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "shopping-app-tflock"
    encrypt        = true
  }

  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 5.50" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

# Two providers because CloudFront + ACM-for-CloudFront MUST be in us-east-1
# regardless of where the rest of the stack lives.
provider "aws" {
  region = var.region
  default_tags {
    tags = merge(var.tags, { Env = "staging" })
  }
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
  default_tags {
    tags = merge(var.tags, { Env = "staging" })
  }
}
