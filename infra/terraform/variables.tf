variable "project_name" {
  description = "Application resource prefix"
  type        = string
  default     = "stratapulse"
}

variable "environment" {
  description = "Deployment environment (dev, staging, prod)"
  type        = string
  default     = "prod"
}

variable "aws_region" {
  description = "Target AWS region"
  type        = string
  default     = "us-east-1"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "db_instance_class" {
  description = "RDS PostgreSQL instance class (t4g.micro is cost-effective for initial production)"
  type        = string
  default     = "db.t4g.micro"
}

variable "db_multi_az" {
  description = "Enable Multi-AZ standby for RDS high availability"
  type        = bool
  default     = false
}

variable "ecs_desired_count" {
  description = "Number of ECS Fargate tasks per service"
  type        = number
  default     = 2
}

variable "acm_certificate_arn" {
  description = "Optional ACM TLS certificate ARN for HTTPS listener on the ALB"
  type        = string
  default     = ""
}

variable "cors_origin" {
  description = "Allowed CORS origin for backend API"
  type        = string
  default     = "https://app.stratapulse.example.com"
}
