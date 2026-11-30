# Gymlane — variables
# Copy terraform.tfvars.example to terraform.tfvars and fill in real values.
# NEVER commit a real terraform.tfvars to git.

variable "project_name" {
  description = "Project prefix used for resource names and tags."
  type        = string
  default     = "gymlane"
}

variable "region" {
  description = "AWS region for all resources."
  type        = string
  default     = "us-east-1"
}

variable "domain_name" {
  description = "Domain for the Route 53 hosted zone and A record (e.g. gymlane.com)."
  type        = string
  default     = "gymlane.com"
}

# --- Database ---

variable "db_username" {
  description = "Master username for all four RDS PostgreSQL instances."
  type        = string
  default     = "gymlane_admin"
}

variable "db_password" {
  description = "Master password for all four RDS PostgreSQL instances. REQUIRED — set it in terraform.tfvars. Use a strong random password."
  type        = string
  sensitive   = true
}

variable "db_instance_class" {
  description = "RDS instance class (same for all four instances)."
  type        = string
  default     = "db.t3.micro"
}

# --- EC2 ---

variable "frontend_instance_type" {
  description = "EC2 instance type for the frontend (React + Nginx)."
  type        = string
  default     = "t3.micro"
}

variable "backend_instance_type" {
  description = "EC2 instance type for the backend (Node + Express + PM2)."
  type        = string
  default     = "t3.micro"
}

variable "key_name" {
  description = "Name of an existing EC2 key pair for SSH access. Leave empty ('') to create instances without a key pair (use SSM Session Manager instead)."
  type        = string
  default     = ""
}

# --- HTTPS (deferred) ---

variable "enable_https" {
  description = "Create the HTTPS :443 ALB listener. Keep false until the ACM certificate is ready (user: certificate later, HTTP only for now)."
  type        = bool
  default     = false
}

variable "acm_certificate_arn" {
  description = "ACM certificate ARN for var.domain_name. Required when enable_https is true; ignored otherwise."
  type        = string
  default     = ""
}

# --- Notifications ---

variable "admin_email" {
  description = "Email address subscribed to the SNS notifications topic (owner must confirm the AWS email). Leave empty ('') to skip the subscription."
  type        = string
  default     = ""
}
