# Gymlane — outputs
# After `terraform apply`, these are the addresses/IDs the app deploy needs.

# --- Load balancer / app URLs ---

output "alb_dns_name" {
  description = "Public DNS name of the Application Load Balancer."
  value       = aws_lb.main.dns_name
}

output "frontend_url" {
  description = "Public URL of the frontend (React app) — use this until the domain resolves."
  value       = "http://${aws_lb.main.dns_name}"
}

output "backend_url" {
  description = "Public base URL of the backend API (all routes under /api/*)."
  value       = "http://${aws_lb.main.dns_name}/api"
}

output "domain_url" {
  description = "Domain URL (works once the registrar nameservers point at the Route 53 zone)."
  value       = "http://${var.domain_name}"
}

# --- EC2 ---

output "frontend_public_ip" {
  description = "Public IP of the frontend EC2 instance (SSH / direct checks)."
  value       = aws_instance.frontend.public_ip
}

output "backend_public_ip" {
  description = "Public IP of the backend EC2 instance (SSH / direct checks)."
  value       = aws_instance.backend.public_ip
}

# --- RDS PostgreSQL — four instances ---

output "rds_endpoints" {
  description = "Map of all four RDS endpoints, keyed by role/panel (admin / member / trainer / reception)."
  value       = { for k, v in aws_db_instance.gymlane : k => v.endpoint }
}

output "rds_main_endpoint" {
  description = "Endpoint of gymlane-admin — THE database the app connects to today (DATABASE_URL host). The app's full 24-table Prisma schema runs on this instance until per-panel wiring is done."
  value       = aws_db_instance.gymlane["admin"].endpoint
}

output "rds_db_names" {
  description = "Map of all four RDS database names."
  value       = { for k, v in aws_db_instance.gymlane : k => v.db_name }
}

output "rds_main_database_url" {
  description = "DATABASE_URL for the backend .env (password is NOT included — fill it in). Points at gymlane-admin only; the other three databases are provisioned for future per-panel wiring."
  value       = "postgresql://${var.db_username}:<DB_PASSWORD>@${aws_db_instance.gymlane["admin"].endpoint}/gymlane?schema=public"
  sensitive   = true
}

# --- S3 ---

output "s3_images_bucket" {
  description = "S3 bucket for gym images / member uploads."
  value       = aws_s3_bucket.images.bucket
}

output "s3_logs_bucket" {
  description = "S3 bucket for the logs archive."
  value       = aws_s3_bucket.logs.bucket
}

# --- Cognito ---

output "cognito_user_pool_id" {
  description = "Cognito User Pool ID (needed if the app is wired to Cognito later)."
  value       = aws_cognito_user_pool.main.id
}

output "cognito_user_pool_client_id" {
  description = "Cognito User Pool Client ID (needed if the app is wired to Cognito later)."
  value       = aws_cognito_user_pool_client.main.id
}

output "cognito_user_pool_domain" {
  description = "Cognito User Pool ID (same as cognito_user_pool_id; kept for clarity)."
  value       = aws_cognito_user_pool.main.id
}

# --- SNS / Route 53 ---

output "sns_topic_arn" {
  description = "ARN of the gymlane-notifications SNS topic."
  value       = aws_sns_topic.notifications.arn
}

output "route53_zone_id" {
  description = "Route 53 hosted zone ID for the domain."
  value       = aws_route53_zone.main.zone_id
}

output "route53_name_servers" {
  description = "Nameservers for the hosted zone — point the domain registrar at these for gymlane.com to resolve."
  value       = aws_route53_zone.main.name_servers
}
