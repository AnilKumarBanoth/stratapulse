# Architecture Overview

## High-Level Cloud-Native Topology (AWS)

StrataPulse follows a stateless three-tier cloud-native architecture deployed on AWS using **Amazon ECS Fargate** behind an **Application Load Balancer**, backed by a private **Amazon RDS PostgreSQL 16** database and **AWS Secrets Manager**.

```mermaid
flowchart LR
    Users["Users / Engineers (HTTPS)"] --> ALB["AWS Application Load Balancer (TLS 1.3)"]
    ALB -->|"/ -> :3000"| Web["ECS Fargate: Next.js Frontend (Private Subnets)"]
    ALB -->|"/api/*, /health* -> :4000"| API["ECS Fargate: Express API (Private Subnets)"]
    API -->|"Prisma TLS"| RDS["Amazon RDS PostgreSQL 16 (Private Subnets)"]
    API -->|"Runtime Secrets"| SM["AWS Secrets Manager"]
    Web -->|"Logs"| CW["Amazon CloudWatch Logs"]
    API -->|"Structured JSON Logs"| CW
    ECR["Amazon ECR (Scanned Images)"] --> Web
    ECR --> API
```

## Why Amazon ECS Fargate (Default) vs. Amazon EKS

- **Cost efficiency**: ECS Fargate avoids the fixed ~\$73/month EKS control plane charge and EC2 worker node baseline overhead while retaining per-task autoscaling, private VPC networking, and IAM task-level least privilege.
- **Kubernetes Portability**: Full Kubernetes manifests (`k8s/`) with `Deployment`, `StatefulSet`, `Ingress`, `ConfigMap`, `Secret` templates, readiness/liveness probes, and `HorizontalPodAutoscaler` are included for teams running Amazon EKS or self-managed Kubernetes.

## Request & Security Flow

1. **Ingress & Headers**: Helmet enforces secure HTTP headers; CORS restricts browser origins to `CORS_ORIGIN`.
2. **Rate Limiting**: API endpoints apply sliding-window rate limits (`300 req / 15 min` general, `40 req / 15 min` on `/auth/login` and `/auth/register`).
3. **Authentication & RBAC**: Short-lived JWT access tokens (`15m`) paired with rotated, SHA-256-hashed database-backed refresh tokens (`7d`). Passwords are hashed with `bcryptjs` (cost factor 12).
4. **Validation & SSRF Guard**: Every payload/query/param passes strict `zod` schemas; synthetic health probes validate protocols (`http`/`https`) and block cloud metadata hosts (`169.254.169.254`).
5. **Observability**: `/health` (liveness) and `/health/ready` (database connectivity check) drive container orchestration probes; `pino` emits JSON logs with automatic secret redaction.
