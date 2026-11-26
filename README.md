# StrataPulse — Cloud-Native Service Reliability & Incident Operations Platform

StrataPulse is a production-ready, cloud-native web platform for microservice observability, synthetic health probing, automated alert rule evaluation, incident command timelines, and role-based audit governance.

## Key Capabilities

- **Public Live Status Portal (`/`)**: Real-time service health grid, recent probe latency sparklines, and active public incident feed.
- **SRE Command Center (`/dashboard`)**: Aggregated operational KPIs (availability %, P95 latency, MTTR), interactive SVG telemetry trend chart, inline incident transitions, and one-click synthetic probing.
- **Service Catalog (`/services` & `/services/[id]`)**: Search, status/environment filtering, pagination, service registration, SSRF-protected synthetic health checks, and automated alert threshold rules.
- **Incident Command (`/incidents` & `/incidents/[id]`)**: SEV1–SEV4 incident declaration, on-call responder assignment, root cause analysis (RCA), and chronological incident timelines.
- **Team RBAC & Audit Trail (`/team`)**: Three-tier least-privilege roles (`ADMIN`, `ENGINEER`, `VIEWER`) and immutable operational audit logging.
- **OpenAPI 3.0.3 Documentation**: Served live at `/api/docs` and `/api/openapi.json`.

## Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Backend**: Node.js 22, Express 5, TypeScript, Zod, Pino structured logging, Helmet, CORS, Rate Limiting, JWT + bcryptjs
- **Database**: PostgreSQL 16 + Prisma ORM 6 (with migrations, composite indexes, and seed data)
- **Testing**: Vitest + Supertest (API & security integration), Playwright (end-to-end browser verification)
- **Containers & Cloud**: Multi-stage Dockerfiles, Docker Compose, Kubernetes manifests (`k8s/`), AWS ECS Fargate + RDS + ALB + Secrets Manager Terraform (`infra/terraform/`), GitHub Actions CI/CD (`.github/workflows/ci-cd.yml`)

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

Then seed initial demo data in another terminal:

```bash
docker compose exec backend npx tsx prisma/seed.ts
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`
- OpenAPI Docs: `http://localhost:4000/api/docs`

## Seeded Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| `ADMIN` | `admin@stratapulse.io` | `StrataPulse#2026` |
| `ENGINEER` | `sre@stratapulse.io` | `StrataPulse#2026` |
| `VIEWER` | `viewer@stratapulse.io` | `StrataPulse#2026` |

## Documentation

- [Architecture & AWS Design](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Installation & Local Setup](docs/INSTALLATION.md)
- [AWS & Kubernetes Deployment Guide](docs/DEPLOYMENT.md)
- [Database Backup & Recovery](docs/DATABASE_BACKUP_RECOVERY.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
