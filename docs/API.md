# REST API Reference

Base URL: `http://localhost:4000/api/v1`  
Interactive Swagger UI: `http://localhost:4000/api/docs`  
OpenAPI 3.0.3 JSON: `http://localhost:4000/api/openapi.json`

## Health & Public Status

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness probe (process uptime & timestamp) |
| `GET` | `/health/ready` | Public | Readiness probe (`SELECT 1` DB check, returns `503` if down) |
| `GET` | `/api/v1/status/public` | Public | Public services, recent check history, and active public incidents |

## Authentication

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | Register a new `ENGINEER` account |
| `POST` | `/api/v1/auth/login` | Public | Authenticate and receive access + refresh tokens |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token and issue a fresh access token |
| `POST` | `/api/v1/auth/logout` | Public | Revoke refresh token and clear HTTP-only cookies |
| `GET` | `/api/v1/auth/me` | Bearer/Cookie | Return authenticated user profile |

## Dashboard, Services & Synthetic Probing

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/summary` | Any authenticated | Aggregated KPIs, latency trend buckets, active incidents |
| `GET` | `/api/v1/services` | Any authenticated | Search/filter/paginate service catalog (`q`, `status`, `environment`, `tier`, `page`, `limit`) |
| `GET` | `/api/v1/services/:id` | Any authenticated | Detailed service view, recent 30 checks, alert rules, linked incidents |
| `POST` | `/api/v1/services` | `ADMIN`, `ENGINEER` | Register a monitored service |
| `PATCH` | `/api/v1/services/:id` | `ADMIN`, `ENGINEER` | Update service metadata or status |
| `DELETE` | `/api/v1/services/:id` | `ADMIN` | Delete a service |
| `POST` | `/api/v1/services/:id/probe` | `ADMIN`, `ENGINEER` | Execute synthetic health probe and evaluate alert rules |
| `POST` | `/api/v1/services/:id/alert-rules` | `ADMIN`, `ENGINEER` | Add latency/failure alert rule |
| `DELETE` | `/api/v1/services/:id/alert-rules/:ruleId` | `ADMIN`, `ENGINEER` | Delete an alert rule |

## Incidents & Team Governance

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/incidents` | Any authenticated | Search/filter/paginate incidents |
| `GET` | `/api/v1/incidents/:id` | Any authenticated | Incident detail + timeline updates |
| `POST` | `/api/v1/incidents` | `ADMIN`, `ENGINEER` | Declare a new incident |
| `PATCH` | `/api/v1/incidents/:id` | `ADMIN`, `ENGINEER` | Update status, assignee, or root cause analysis |
| `POST` | `/api/v1/incidents/:id/updates` | `ADMIN`, `ENGINEER` | Append timeline entry and update status |
| `GET` | `/api/v1/users` | Any authenticated | List team members |
| `PATCH` | `/api/v1/users/:id/role` | `ADMIN` | Update user RBAC role or active state |
| `GET` | `/api/v1/audit-logs` | `ADMIN`, `ENGINEER` | Paginated operational audit logs |
