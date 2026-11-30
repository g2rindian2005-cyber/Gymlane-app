# ============================================================================
# Gymlane — Smart Gym Management & Automation System
# AWS infrastructure (Terraform)
#
# Architecture (user spec):
#   Route 53 (gymlane.com) -> ALB (HTTP :80 now; HTTPS :443 later)
#     -> Frontend EC2 (React + Nginx) + Backend EC2 (Node + Express + PM2)
#     -> RDS PostgreSQL (one database: gymlane, 24 tables via Prisma)
#     + S3 (images + logs archive) + Cognito + SNS + CloudWatch
#
# ALL resources are created by Terraform. No manual console/CLI steps
# are needed for the infrastructure. The app code itself is deployed
# onto the EC2 instances afterwards (see README.md).
#
# HTTPS is DEFERRED by the user ("certificate ka mat karo abhi"):
#   - No ACM certificate and no :443 listener are created now.
#   - Set var.enable_https = true and var.acm_certificate_arn to add
#     HTTPS later — see the clearly-marked block near the ALB listener.
# ============================================================================

terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = var.project_name
      Environment = "production"
      ManagedBy   = "terraform"
    }
  }
}

# ----------------------------------------------------------------------------
# Data sources (no hardcoded account IDs or AMI IDs)
# ----------------------------------------------------------------------------

data "aws_caller_identity" "current" {}

# First two AZs in the region (us-east-1a / us-east-1b in us-east-1).
data "aws_availability_zones" "available" {
  state = "available"
}

# Latest Amazon Linux 2023 (x86_64) — looked up at apply time, never hardcoded.
data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-*-x86_64"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

locals {
  az_a = data.aws_availability_zones.available.names[0]
  az_b = data.aws_availability_zones.available.names[1]

  # S3 bucket names must be globally unique: project + purpose + account ID.
  # A fresh deploy into a new account therefore never hits 409
  # BucketAlreadyExists.
  images_bucket = "${var.project_name}-images-${data.aws_caller_identity.current.account_id}"
  logs_bucket   = "${var.project_name}-logs-${data.aws_caller_identity.current.account_id}"
}

# ============================================================================
# Networking — dedicated VPC
# ============================================================================

resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = { Name = "${var.project_name}-vpc" }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = { Name = "${var.project_name}-igw" }
}

# Public subnets — ALB + both EC2 instances (they need public IPs).
resource "aws_subnet" "public_a" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.1.0/24"
  availability_zone       = local.az_a
  map_public_ip_on_launch = true

  tags = { Name = "${var.project_name}-public-a" }
}

resource "aws_subnet" "public_b" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.2.0/24"
  availability_zone       = local.az_b
  map_public_ip_on_launch = true

  tags = { Name = "${var.project_name}-public-b" }
}

# Private subnets — RDS only. No NAT Gateway (cost): EC2 in the public
# subnets reach RDS in the private subnets inside the same VPC, and RDS
# itself never needs outbound internet access.
resource "aws_subnet" "private_a" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.11.0/24"
  availability_zone = local.az_a

  tags = { Name = "${var.project_name}-private-a" }
}

resource "aws_subnet" "private_b" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.12.0/24"
  availability_zone = local.az_b

  tags = { Name = "${var.project_name}-private-b" }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = { Name = "${var.project_name}-public-rt" }
}

resource "aws_route_table_association" "public_a" {
  subnet_id      = aws_subnet.public_a.id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table_association" "public_b" {
  subnet_id      = aws_subnet.public_b.id
  route_table_id = aws_route_table.public.id
}

# ============================================================================
# Security groups
# ============================================================================

# ALB: public HTTP only (HTTPS :443 is added later with the certificate).
resource "aws_security_group" "alb" {
  name        = "${var.project_name}-alb-sg"
  description = "ALB - allow HTTP from the internet"
  vpc_id      = aws_vpc.main.id

  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # HTTPS :443 — added with the ACM certificate (camera scanner needs HTTPS).
  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${var.project_name}-alb-sg" }
}

# EC2: HTTP/HTTPS only from the ALB, SSH from anywhere.
# TODO (production): restrict the SSH ingress CIDR to your own IP.
resource "aws_security_group" "ec2" {
  name        = "${var.project_name}-ec2-sg"
  description = "EC2 - HTTP/HTTPS from ALB, SSH for admin"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "HTTP from ALB"
    from_port       = 80
    to_port         = 80
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }

  ingress {
    description     = "HTTPS from ALB (used once the certificate is added)"
    from_port       = 443
    to_port         = 443
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }

  ingress {
    description     = "Backend API from ALB"
    from_port       = 5000
    to_port         = 5000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }

  ingress {
    description = "SSH (restrict to your IP in production)"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${var.project_name}-ec2-sg" }
}

# RDS: PostgreSQL only from the EC2 instances — nothing else can reach it.
resource "aws_security_group" "rds" {
  name        = "${var.project_name}-rds-sg"
  description = "RDS - PostgreSQL only from the EC2 instances"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "PostgreSQL from EC2"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ec2.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${var.project_name}-rds-sg" }
}

# ============================================================================
# Application Load Balancer
# ============================================================================

resource "aws_lb" "main" {
  name               = "${var.project_name}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.alb.id]
  subnets            = [aws_subnet.public_a.id, aws_subnet.public_b.id]

  tags = { Name = "${var.project_name}-alb" }
}

# Frontend target group — React app served by Nginx on port 80.
resource "aws_lb_target_group" "frontend" {
  name     = "${var.project_name}-fe-tg"
  port     = 80
  protocol = "HTTP"
  vpc_id   = aws_vpc.main.id

  health_check {
    path                = "/"
    protocol            = "HTTP"
    healthy_threshold   = 2
    unhealthy_threshold = 5
    timeout             = 5
    interval            = 30
    matcher             = "200"
  }

  tags = { Name = "${var.project_name}-fe-tg" }
}

# Backend target group — Node/Express API on port 5000.
# Health check uses the app's real endpoint GET /api/health (see
# backend/src/index.js — returns {"status":"ok"}).
resource "aws_lb_target_group" "backend" {
  name     = "${var.project_name}-be-tg"
  port     = 5000
  protocol = "HTTP"
  vpc_id   = aws_vpc.main.id

  health_check {
    path                = "/api/health"
    protocol            = "HTTP"
    healthy_threshold   = 2
    unhealthy_threshold = 5
    timeout             = 5
    interval            = 30
    matcher             = "200"
  }

  tags = { Name = "${var.project_name}-be-tg" }
}

resource "aws_lb_target_group_attachment" "frontend" {
  target_group_arn = aws_lb_target_group.frontend.arn
  target_id        = aws_instance.frontend.id
  port             = 80
}

resource "aws_lb_target_group_attachment" "backend" {
  target_group_arn = aws_lb_target_group.backend.arn
  target_id        = aws_instance.backend.id
  port             = 5000
}

# HTTP listener :80 — path-based routing.
#   /api/*  -> backend target group (Node/Express, :5000)
#   default -> frontend target group (React/Nginx, :80)
resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.frontend.arn
  }

  tags = { Name = "${var.project_name}-http-listener" }
}

resource "aws_lb_listener_rule" "api" {
  listener_arn = aws_lb_listener.http.arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }

  condition {
    path_pattern {
      values = ["/api/*"]
    }
  }
}

# ----------------------------------------------------------------------------
# HTTPS :443 — DEFERRED BY THE USER ("certificate ka mat karo abhi").
# Nothing below is created while var.enable_https = false (the default).
#
# To add HTTPS later:
#   1. Request/validate an ACM certificate for var.domain_name in
#      us-east-1 (or import an existing one) and copy its ARN.
#   2. Set in terraform.tfvars:
#        enable_https        = true
#        acm_certificate_arn = "arn:aws:acm:us-east-1:<account>:certificate/<id>"
#   3. Run: terraform apply
#   4. (Optional) add an HTTP->HTTPS redirect by changing the :80
#      listener's default action to a redirect.
# ----------------------------------------------------------------------------
resource "aws_lb_listener" "https" {
  count = var.enable_https ? 1 : 0

  load_balancer_arn = aws_lb.main.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-2016-08"
  certificate_arn   = var.acm_certificate_arn

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.frontend.arn
  }

  lifecycle {
    precondition {
      condition     = var.acm_certificate_arn != ""
      error_message = "enable_https is true but acm_certificate_arn is empty. Set the ACM certificate ARN in terraform.tfvars."
    }
  }

  tags = { Name = "${var.project_name}-https-listener" }
}

resource "aws_lb_listener_rule" "api_https" {
  count = var.enable_https ? 1 : 0

  listener_arn = aws_lb_listener.https[0].arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.backend.arn
  }

  condition {
    path_pattern {
      values = ["/api/*"]
    }
  }
}

# ============================================================================
# EC2 — Frontend (React + Nginx) and Backend (Node + Express + PM2)
# ============================================================================

# The app code itself is deployed onto these instances afterwards
# (see README.md). user_data only prepares the servers: it installs
# Nginx / Node 20 / PM2 / git and creates the app directories plus a
# placeholder page so the ALB health checks pass before the first deploy.

resource "aws_instance" "frontend" {
  ami                    = data.aws_ami.al2023.id
  instance_type          = var.frontend_instance_type
  subnet_id              = aws_subnet.public_a.id
  vpc_security_group_ids = [aws_security_group.ec2.id]
  key_name               = var.key_name != "" ? var.key_name : null
  user_data              = file("${path.module}/user_data/frontend.sh")

  tags = {
    Name = "${var.project_name}-frontend"
    Role = "frontend"
  }
}

resource "aws_instance" "backend" {
  ami                    = data.aws_ami.al2023.id
  instance_type          = var.backend_instance_type
  subnet_id              = aws_subnet.public_b.id
  vpc_security_group_ids = [aws_security_group.ec2.id]
  key_name               = var.key_name != "" ? var.key_name : null
  user_data              = file("${path.module}/user_data/backend.sh")

  tags = {
    Name = "${var.project_name}-backend"
    Role = "backend"
  }
}

# ============================================================================
# RDS PostgreSQL — FOUR instances (user spec: "esme 4 rds banao")
# ============================================================================
#
# ONE instance per role/panel (user's mapping):
#   1. gymlane-admin     — Admin panel database
#   2. gymlane-member    — Member panel database
#   3. gymlane-trainer   — Trainer panel database
#   4. gymlane-reception — Receptionist panel database
#
# IMPORTANT: today the application uses ONE database with 24 tables
# (Prisma). These 4 per-role databases are provisioned per the user's
# architecture, and wiring each panel to its own database is a separate
# app-integration step. Until then, the app's full 24-table schema runs
# on the gymlane-admin instance (its database is named `gymlane`, so
# the app's DATABASE_URL keeps the same database name — only the host
# changes to the gymlane-admin endpoint).
#
# All four share one DB subnet group (private subnets) and one RDS
# security group (PostgreSQL 5432 from the EC2 security group only),
# so every instance has exactly the same network posture.

locals {
  rds_instances = {
    admin = {
      identifier = "gymlane-admin"
      db_name    = "gymlane"
      purpose    = "Admin panel database - hosts the apps full 24-table Prisma schema today - DATABASE_URL points here"
    }
    member = {
      identifier = "gymlane-member"
      db_name    = "gymlane_member"
      purpose    = "Member panel database - future per-panel wiring"
    }
    trainer = {
      identifier = "gymlane-trainer"
      db_name    = "gymlane_trainer"
      purpose    = "Trainer panel database - future per-panel wiring"
    }
    reception = {
      identifier = "gymlane-reception"
      db_name    = "gymlane_reception"
      purpose    = "Receptionist panel database - future per-panel wiring"
    }
  }
}

resource "aws_db_subnet_group" "main" {
  name       = "${var.project_name}-db-subnet-group"
  subnet_ids = [aws_subnet.private_a.id, aws_subnet.private_b.id]

  tags = { Name = "${var.project_name}-db-subnet-group" }
}

resource "aws_db_instance" "gymlane" {
  for_each = local.rds_instances

  identifier        = each.value.identifier
  engine            = "postgres"
  engine_version    = "16"
  instance_class    = var.db_instance_class
  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = each.value.db_name
  username = var.db_username
  password = var.db_password

  multi_az                = false
  publicly_accessible     = false
  deletion_protection     = false
  skip_final_snapshot     = true
  backup_retention_period = 0

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]

  enabled_cloudwatch_logs_exports = ["postgresql"]

  tags = {
    Name    = each.value.identifier
    Purpose = each.value.purpose
  }
}

# ============================================================================
# S3 — images bucket + logs archive bucket
# ============================================================================

resource "aws_s3_bucket" "images" {
  bucket = local.images_bucket

  tags = {
    Name    = local.images_bucket
    Purpose = "Gym images / member uploads"
  }
}

resource "aws_s3_bucket" "logs" {
  bucket = local.logs_bucket

  tags = {
    Name    = local.logs_bucket
    Purpose = "Logs archive"
  }
}

resource "aws_s3_bucket_versioning" "images" {
  bucket = aws_s3_bucket.images.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_versioning" "logs" {
  bucket = aws_s3_bucket.logs.id

  versioning_configuration {
    status = "Enabled"
  }
}

# Private buckets — no public access, ever.
resource "aws_s3_bucket_public_access_block" "images" {
  bucket = aws_s3_bucket.images.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_public_access_block" "logs" {
  bucket = aws_s3_bucket.logs.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# Logs archive: Standard-IA after 30 days, Glacier after 90 days,
# old versions expire after 30 days.
resource "aws_s3_bucket_lifecycle_configuration" "logs" {
  bucket = aws_s3_bucket.logs.id

  rule {
    id     = "archive-logs"
    status = "Enabled"

    filter {} # applies to the whole bucket

    transition {
      days          = 30
      storage_class = "STANDARD_IA"
    }

    transition {
      days          = 90
      storage_class = "GLACIER"
    }

    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

# Images: abort stalled multipart uploads after 7 days.
resource "aws_s3_bucket_lifecycle_configuration" "images" {
  bucket = aws_s3_bucket.images.id

  rule {
    id     = "abort-incomplete-uploads"
    status = "Enabled"

    filter {} # applies to the whole bucket

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

# ============================================================================
# Cognito — User Pool + Client + 4 role groups
# ============================================================================
#
# NOTE: the current app authenticates with JWT + bcrypt (see
# backend/src/middleware/auth.js), NOT Cognito. This pool is
# provisioned per the user's architecture; wiring the app to it is a
# separate step. The pool ID + client ID are in the outputs.

resource "aws_cognito_user_pool" "main" {
  name = "${var.project_name}-users"

  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  password_policy {
    minimum_length    = 8
    require_lowercase = true
    require_numbers   = true
    require_uppercase = false
    require_symbols   = false
  }

  # Self sign-up ON.
  admin_create_user_config {
    allow_admin_create_user_only = false
  }

  email_configuration {
    email_sending_account = "COGNITO_DEFAULT"
  }

  tags = { Name = "${var.project_name}-users" }
}

resource "aws_cognito_user_pool_client" "main" {
  name = "${var.project_name}-web-client"

  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret = false # public client (SPA) — no client secret

  explicit_auth_flows = [
    "ALLOW_USER_SRP_AUTH",
    "ALLOW_USER_PASSWORD_AUTH",
    "ALLOW_REFRESH_TOKEN_AUTH",
  ]

  prevent_user_existence_errors = "ENABLED"
  supported_identity_providers  = ["COGNITO"]
}

# Gymlane roles: Admin / Member / Trainer / Receptionist.
resource "aws_cognito_user_group" "roles" {
  for_each = {
    admin        = { name = "Admin", precedence = 1, description = "Gym owner / admin" }
    member       = { name = "Member", precedence = 2, description = "Gym member" }
    trainer      = { name = "Trainer", precedence = 3, description = "Trainer" }
    receptionist = { name = "Receptionist", precedence = 4, description = "Receptionist" }
  }

  name         = each.value.name
  user_pool_id = aws_cognito_user_pool.main.id
  precedence   = each.value.precedence
  description  = each.value.description
}

# ============================================================================
# SNS — notifications topic
# ============================================================================

resource "aws_sns_topic" "notifications" {
  name = "${var.project_name}-notifications"

  tags = { Name = "${var.project_name}-notifications" }
}

# Email subscription for the admin (owner must confirm the email AWS sends).
resource "aws_sns_topic_subscription" "admin_email" {
  count = var.admin_email != "" ? 1 : 0

  topic_arn = aws_sns_topic.notifications.arn
  protocol  = "email"
  endpoint  = var.admin_email
}

# ============================================================================
# CloudWatch — log groups + CPU alarms
# ============================================================================

resource "aws_cloudwatch_log_group" "alb" {
  name              = "/aws/alb/${var.project_name}"
  retention_in_days = 30

  tags = { Name = "${var.project_name}-alb-logs" }
}

resource "aws_cloudwatch_log_group" "frontend" {
  name              = "/${var.project_name}/frontend"
  retention_in_days = 30

  tags = { Name = "${var.project_name}-frontend-logs" }
}

resource "aws_cloudwatch_log_group" "backend" {
  name              = "/${var.project_name}/backend"
  retention_in_days = 30

  tags = { Name = "${var.project_name}-backend-logs" }
}

# One log group per RDS instance (RDS writes here via
# enabled_cloudwatch_logs_exports = ["postgresql"]).
resource "aws_cloudwatch_log_group" "rds" {
  for_each = local.rds_instances

  name              = "/aws/rds/instance/${each.value.identifier}/postgresql"
  retention_in_days = 30

  tags = { Name = "${var.project_name}-${each.key}-rds-logs" }
}

# CPU alarms — one per EC2 + one per RDS instance, all alerting SNS.
resource "aws_cloudwatch_metric_alarm" "ec2_cpu" {
  for_each = {
    frontend = aws_instance.frontend.id
    backend  = aws_instance.backend.id
  }

  alarm_name          = "${var.project_name}-${each.key}-high-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "CPU above 80% for 10 minutes on ${var.project_name} ${each.key} EC2"

  dimensions = {
    InstanceId = each.value
  }

  alarm_actions = [aws_sns_topic.notifications.arn]

  tags = { Name = "${var.project_name}-${each.key}-high-cpu" }
}

resource "aws_cloudwatch_metric_alarm" "rds_cpu" {
  for_each = local.rds_instances

  alarm_name          = "${var.project_name}-${each.key}-rds-high-cpu"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/RDS"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "CPU above 80% for 10 minutes on RDS ${each.value.identifier}"

  dimensions = {
    DBInstanceIdentifier = each.value.identifier
  }

  alarm_actions = [aws_sns_topic.notifications.arn]

  tags = { Name = "${var.project_name}-${each.key}-rds-high-cpu" }
}

# ============================================================================
# Route 53 — hosted zone + A record (alias) to the ALB
# ============================================================================
#
# The zone is created here, but gymlane.com only resolves through it
# once the domain's registrar nameservers point at the Route 53
# nameservers (see the route53_name_servers output). Until then, use
# the ALB DNS name from the outputs.

resource "aws_route53_zone" "main" {
  name = var.domain_name

  tags = { Name = "${var.project_name}-zone" }
}

resource "aws_route53_record" "apex" {
  zone_id = aws_route53_zone.main.zone_id
  name    = var.domain_name
  type    = "A"

  alias {
    name                   = aws_lb.main.dns_name
    zone_id                = aws_lb.main.zone_id
    evaluate_target_health = true
  }
}
