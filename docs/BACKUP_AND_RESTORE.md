# BACKUP AND RESTORE — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. DATABASE BACKUP

### Full Backup
```bash
pg_dump "$DATABASE_URL" > backup_$(date +%Y%m%d_%H%M%S).sql
```

### Schema Only
```bash
pg_dump --schema-only "$DATABASE_URL" > schema_backup.sql
```

### Data Only
```bash
pg_dump --data-only "$DATABASE_URL" > data_backup.sql
```

---

## 2. DATABASE RESTORE

### Full Restore
```bash
psql "$DATABASE_URL" < backup_file.sql
```

### Restore to New Database
```bash
createdb alimodes_restore
psql "postgresql://user:password@host:5432/alimodes_restore" < backup_file.sql
```

---

## 3. FILE BACKUP

Uploaded files are stored in `server/uploads/` (development) or object storage (production).

### Local Backup
```bash
tar -czf uploads_backup_$(date +%Y%m%d_%H%M%S).tar.gz server/uploads/
```

### Object Storage Backup
Use your object storage provider's backup features (versioning, cross-region replication, etc.)

---

## 4. BACKUP STRATEGY

| Component | Frequency | Retention | Method |
|-----------|-----------|-----------|--------|
| PostgreSQL database | Daily | 30 days | `pg_dump` + automated |
| Uploaded files | Weekly | 90 days | Object storage versioning |
| Application code | Per commit | Indefinite | Git repository |
| Environment variables | Per change | Indefinite | Secure secret manager |

---

## 5. DISASTER RECOVERY

### RPO (Recovery Point Objective)
- Database: 24 hours (daily backups)
- Files: 7 days (weekly backups)

### RTO (Recovery Time Objective)
- Database: 4 hours
- Application: 2 hours

### Recovery Steps
1. Provision new PostgreSQL instance
2. Restore database from latest backup
3. Configure environment variables
4. Deploy application
5. Verify health endpoint
6. Verify critical functions (auth, products, orders)

---

## 6. BACKUP VERIFICATION

Test restores quarterly:
1. Restore backup to test database
2. Run application against restored database
3. Verify critical functions work
4. Document any issues
