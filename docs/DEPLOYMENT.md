# Cloud Deployment Guide (AWS ECS Fargate & Kubernetes)

## 1. AWS Infrastructure Provisioning with Terraform

All AWS infrastructure is defined under `infra/terraform/`.

### Prerequisites
- AWS CLI configured with an IAM role/user having VPC, ECS, ECR, RDS, ALB, Secrets Manager, and IAM permissions.
- Terraform `>= 1.8.0`.

### Steps
1. Create a variables file:
   ```bash
   cd infra/terraform
   cp terraform.tfvars.example terraform.tfvars
   ```
   Edit `terraform.tfvars` with your target `aws_region`, `cors_origin`, and optional `acm_certificate_arn` for HTTPS.
2. Initialize and inspect the execution plan:
   ```bash
   terraform init
   terraform plan -out=tfplan
   ```
3. Apply infrastructure (creates VPC, subnets, NAT Gateway, ALB, RDS PostgreSQL, Secrets Manager secrets, ECR repos, ECS cluster & services):
   ```bash
   terraform apply tfplan
   ```
4. Build and push Docker images to the provisioned ECR repositories (`terraform output ecr_backend_repository_url` / `ecr_frontend_repository_url`):
   ```bash
   aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-1.amazonaws.com
   docker build -t <ECR_BACKEND_URL>:latest ./backend
   docker push <ECR_BACKEND_URL>:latest
   docker build --build-arg NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1 -t <ECR_FRONTEND_URL>:latest ./frontend
   docker push <ECR_FRONTEND_URL>:latest
   ```
5. Force a new ECS deployment so tasks pull the pushed images and automatically execute `npx prisma migrate deploy`:
   ```bash
   aws ecs update-service --cluster stratapulse-prod-cluster --service stratapulse-prod-backend --force-new-deployment
   aws ecs update-service --cluster stratapulse-prod-cluster --service stratapulse-prod-frontend --force-new-deployment
   ```

---

## 2. Kubernetes Deployment (`k8s/`)

1. Create namespace and configuration:
   ```bash
   kubectl apply -f k8s/namespace.yaml
   kubectl apply -f k8s/configmap.yaml
   ```
2. Create real secrets from `k8s/secret.template.yaml` (never commit real secrets to Git):
   ```bash
   kubectl create secret generic stratapulse-secrets -n stratapulse \
     --from-literal=POSTGRES_USER=stratapulse \
     --from-literal=POSTGRES_PASSWORD='<STRONG_PASSWORD>' \
     --from-literal=POSTGRES_DB=stratapulse \
     --from-literal=DATABASE_URL='postgresql://stratapulse:<STRONG_PASSWORD>@stratapulse-postgres:5432/stratapulse?schema=public' \
     --from-literal=JWT_SECRET='<64_CHAR_HEX>' \
     --from-literal=JWT_REFRESH_SECRET='<64_CHAR_HEX>'
   ```
3. Deploy PostgreSQL, backend, frontend, autoscaling, and ingress:
   ```bash
   kubectl apply -f k8s/postgres-statefulset.yaml
   kubectl apply -f k8s/backend-deployment.yaml
   kubectl apply -f k8s/frontend-deployment.yaml
   kubectl apply -f k8s/hpa.yaml
   kubectl apply -f k8s/ingress.yaml
   ```
