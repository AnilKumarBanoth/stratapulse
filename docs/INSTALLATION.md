# Installation & Local Development Guide

## Prerequisites

- **Option A (Recommended): Docker & Docker Compose** (no local PostgreSQL installation required)
- **Option B (Native Node.js without Docker)**: Node.js 22+, npm 10+ (includes an embedded local PostgreSQL wire-protocol server via `@electric-sql/pglite-socket` for zero-dependency development, or connect your own PostgreSQL 16 instance).

---

## Option A: Single-Command Docker Compose

1. Copy the root environment template:
   ```bash
   cp .env.example .env
   ```
2. Build and start PostgreSQL, the Express API, and the Next.js web app:
   ```bash
   docker compose up --build
   ```
3. Seed demo users, services, checks, and incidents:
   ```bash
   docker compose exec backend npx tsx prisma/seed.ts
   ```
4. Open `http://localhost:3000`.

---

## Option B: Local Node.js Development (No Docker / No AWS Required)

### 1. Start PostgreSQL
- **If you have local PostgreSQL 16**: create database `stratapulse` and configure `backend/.env`.
- **If you do not have PostgreSQL installed**: run the bundled local PostgreSQL wire server in terminal 1:
  ```bash
  cd backend
  npm install
  npm run db:local
  ```
  (Set `DATABASE_URL="postgresql://stratapulse:stratapulse_dev_password_change_me@127.0.0.1:5432/stratapulse?schema=public&pgbouncer=true&connection_limit=1"` in `backend/.env` when using `db:local`.)

### 2. Migrate, Seed, and Start Backend
In terminal 2:
```bash
cd backend
cp .env.example .env
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed.ts
npm run dev
```

### 3. Install and Start Frontend
In terminal 3:
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

### 4. Run Automated Tests
```bash
# Backend API & security integration tests
cd backend && npm test

# Frontend TypeScript & production build
cd frontend && npm run typecheck && npm run build

# Playwright end-to-end browser tests (with backend + frontend running)
cd frontend && npm run test:e2e
```
