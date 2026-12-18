# PRODUCTION CHECKLIST — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. PRE-DEPLOYMENT

### Infrastructure
- [ ] PostgreSQL instance provisioned
- [ ] `DATABASE_URL` obtained and tested
- [ ] Object storage configured (or local disk for single instance)
- [ ] Domain name configured with DNS
- [ ] SSL certificate provisioned (Let's Encrypt or provider)

### Environment Variables
- [ ] `DATABASE_URL` set in production environment
- [ ] `SESSION_SECRET` generated (64+ random chars)
- [ ] `NODE_ENV=production`
- [ ] `CORS_ORIGIN` set to production frontend URL
- [ ] `FRONTEND_URL` set to production frontend URL
- [ ] `UPLOAD_DIR` set (production path)
- [ ] Rate limiting values configured

### Security
- [ ] HTTPS enforced
- [ ] `SESSION_SECRET` not committed to git
- [ ] `.env` file not committed to git
- [ ] `.env.example` has placeholder values only
- [ ] No hardcoded credentials in source code
- [ ] CORS restricted to production origins
- [ ] Secure cookies enabled (SameSite=Strict, Secure)

### Database
- [ ] Migration `001_initial.sql` applied
- [ ] Migration `002_password_reset_tokens.sql` applied
- [ ] Migration status verified (`npm run db:migrate:status`)
- [ ] Backup strategy configured
- [ ] Restore procedure tested

### Application
- [ ] Frontend build passes (`npm run build`)
- [ ] TypeScript check passes (`npm run lint`)
- [ ] Unit tests pass (`npm run test`)
- [ ] Backend starts successfully
- [ ] Health endpoint returns `{"status": "ok"}`

---

## 2. DEPLOYMENT

### Frontend
- [ ] `npm run build` produces `dist/` directory
- [ ] Static assets served from CDN or web server
- [ ] SPA fallback configured (all routes serve `index.html`)

### Backend
- [ ] `npm run server:dev` starts successfully
- [ ] Port 3001 accessible
- [ ] CORS configured for frontend origin
- [ ] Rate limiting active
- [ ] Health check endpoint responds

### Database
- [ ] Connection pool configured (max 20 connections)
- [ ] SSL enabled (if required by provider)
- [ ] Indexes created (from migration)
- [ ] Triggers created (updated_at)

---

## 3. POST-DEPLOYMENT VERIFICATION

### Critical Functions
- [ ] Public homepage loads
- [ ] Product list loads from API
- [ ] Product detail page loads
- [ ] Admin login works
- [ ] Admin can create/edit products
- [ ] Order creation works
- [ ] Password reset request works
- [ ] File upload works (product image, receipt)
- [ ] Audit logs capture admin actions

### Security
- [ ] Unauthenticated users cannot access admin routes
- [ ] API returns 401 for missing session
- [ ] API returns 403 for insufficient permissions
- [ ] Password reset tokens expire after 1 hour
- [ ] Rate limiting triggers after 5 auth attempts

### Performance
- [ ] Page load < 3 seconds
- [ ] API response < 500ms
- [ ] Database queries < 100ms (95th percentile)

---

## 4. ONGOING OPERATIONS

- [ ] Monitoring alerts configured (health check failures)
- [ ] Log aggregation configured
- [ ] Database backups automated (daily)
- [ ] File backups automated (weekly)
- [ ] Security patches applied regularly
- [ ] Dependency vulnerabilities checked (`npm audit`)
- [ ] SSL certificate auto-renewal configured

---

## 5. BLOCKERS (DO NOT DEPLOY IF)

- [ ] `DATABASE_URL` not configured
- [ ] `SESSION_SECRET` not set
- [ ] Migration not applied to production database
- [ ] HTTPS not available
- [ ] No backup strategy in place
