# OPERATIONS — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. SERVICE MONITORING

### Health Check
```bash
curl https://api.yourdomain.com/health
```

Expected response: `{"status": "ok", "database": "connected"}`

### Logging
- Application logs to stdout/stderr
- Slow queries (>1s) logged in development
- Error stack traces logged (development only)
- Production: configure log aggregation (ELK, Datadog, etc.)

### Metrics
- Database connection pool usage
- API response times
- Error rates
- Rate limit hits

---

## 2. DATABASE OPERATIONS

### Migration
```bash
npm run db:migrate
npm run db:migrate:status
```

### Backup
```bash
pg_dump "$DATABASE_URL" > backup_$(date +%Y%m%d_%H%M%S).sql
```

### Restore
```bash
psql "$DATABASE_URL" < backup_file.sql
```

---

## 3. APPLICATION OPERATIONS

### Start
```bash
npm run server:dev
```

### Stop
```bash
# Send SIGTERM
kill <pid>
```

### Restart
```bash
# Stop then start
```

### Logs
```bash
# Check application logs (platform-specific)
# Docker: docker logs <container>
# Railway: railway logs
# Render: render logs
```

---

## 4. SECURITY OPERATIONS

### Password Reset
Users can request password reset via `/api/auth/password-reset/request`. Reset tokens expire after 1 hour and are single-use.

### Account Deactivation
Admins can deactivate users via the admin panel. Deactivated users cannot log in.

### Session Revocation
Logout clears the session cookie. Server-side session revocation is supported via the `sessions` table.

### Audit Logs
All admin actions are logged. View via `/api/audit-logs` (admin only).

---

## 5. INCIDENT RESPONSE

| Incident | Response |
|----------|----------|
| Database down | Check connection string, pool status, network |
| High error rate | Check logs, recent deployments, dependencies |
| Security breach | Rotate `SESSION_SECRET`, revoke sessions, review audit logs |
| Data loss | Restore from backup, verify integrity |

---

## 6. SUPPORT CONTACTS

- Platform hosting: Your deployment provider
- Database: Your PostgreSQL provider
- Application: Development team
