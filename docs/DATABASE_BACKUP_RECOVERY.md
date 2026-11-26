# Database Backup & Recovery Guide

## Automated Backups on Amazon RDS

The Terraform configuration (`infra/terraform/data_secrets.tf`) enables:
- **Encrypted storage** at rest (`storage_encrypted = true`).
- **7-day automated daily snapshots** (`backup_retention_period = 7`) supporting Point-in-Time Recovery (PITR) to any 5-minute window.
- **Deletion protection** in `prod` (`deletion_protection = true`).

### Point-in-Time Recovery (AWS CLI)
```bash
aws rds restore-db-instance-to-point-in-time \
  --source-db-instance-identifier stratapulse-prod-pg \
  --target-db-instance-identifier stratapulse-prod-pg-restored \
  --restore-time 2026-11-26T18:00:00Z
```

## Manual Logical Backups (`pg_dump` / `pg_restore`)

### Create Compressed Backup
```bash
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl --file="stratapulse_$(date +%Y%m%d_%H%M%S).dump"
```

### Restore Backup
```bash
pg_restore --clean --if-exists --no-owner --dbname="$DATABASE_URL" stratapulse_YYYYMMDD_HHMMSS.dump
```

## Migration Rollback & Recovery
- Always inspect `npx prisma migrate status` before deploying schema changes.
- Test migrations against a staging snapshot first; forward-fix schema changes via new Prisma migrations rather than editing applied migration files.
