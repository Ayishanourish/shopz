variable "name" {
  type = string
}

variable "cidr" {
  type    = string
  default = "10.0.0.0/16"
}

# true: one NAT gateway shared across AZs (cheap, no zonal HA)
# false: one NAT per AZ (HA, ~$32/mo per extra)
variable "single_nat" {
  type    = bool
  default = true
}

variable "tags" {
  type    = map(string)
  default = {}
}
