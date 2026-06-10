variable "name"               { type = string }
variable "subnet_ids"         { type = list(string) }
variable "security_group_id"  { type = string }

variable "node_type" {
  type    = string
  default = "cache.t4g.micro"
}

# 1 = single primary; 2+ = primary + replicas with automatic failover
variable "num_cache_clusters" {
  type    = number
  default = 1
}

variable "snapshot_retention_days" {
  type    = number
  default = 1
}

variable "tags" {
  type    = map(string)
  default = {}
}
