# Troubleshooting Guide

## 1. Backend fails readiness check (`503` on `/health/ready`)
- **Cause**: PostgreSQL is not running or `DATABASE_URL` is incorrect.
- **Fix**: Verify PostgreSQL is listening on port `5432` (or start `npm run db:local` for zero-Docker local dev). Confirm credentials match `.env`.

## 2. Prisma error `42P05: prepared statement "s0" already exists`
- **Cause**: Connecting through a shared session/transaction pooler (`PgBouncer` or `pglite-socket`).
- **Fix**: Append `?schema=public&pgbouncer=true&connection_limit=1` to `DATABASE_URL`.

## 3. Frontend displays CORS or Network Error
- **Cause**: `CORS_ORIGIN` on the backend does not match the frontend URL (`http://localhost:3000`).
- **Fix**: Ensure `backend/.env` has `CORS_ORIGIN=http://localhost:3000` and `frontend/.env.local` has `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`.

## 4. `JWT_SECRET` startup failure in production
- **Cause**: `NODE_ENV=production` refuses default `dev-only-*` JWT secrets by design.
- **Fix**: Generate strong random 32+ character secrets for `JWT_SECRET` and `JWT_REFRESH_SECRET`.

## 5. Playwright tests fail to launch browser
- **Cause**: Neither Playwright Chromium nor system Google Chrome was found.
- **Fix**: Run `npx playwright install chromium` inside `frontend/`.
