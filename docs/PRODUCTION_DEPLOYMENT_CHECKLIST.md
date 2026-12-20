# HOOD — Production Deployment Checklist

## Pre-Deployment (Owner Actions)

### 1. Database Credentials
- [ ] Rotate Supabase password (previously exposed)
- [ ] Obtain Supabase DATABASE_URL from Supabase Dashboard → Settings → Database
- [ ] Take pre-migration Supabase backup (read-only pg_dump)
- [ ] Verify backup file exists and is readable

### 2. Migration
- [ ] Review `docs/PRODUCTION_MIGRATION_APPROVAL.md`
- [ ] Apply migration `005_add_customer_role.sql` to Supabase (single transaction)
- [ ] Verify migration 005 recorded exactly once in `schema_migrations`

### 3. Data Migration
- [ ] Restore verified local backup to Supabase (data-only, schema_migrations excluded)
- [ ] Verify all 20 table row counts match source
- [ ] Verify audit_logs = 34 (32 source + 2 existing)
- [ ] Verify super_admin account intact (UUID, bcrypt hash, role, active, session_version)

### 4. Vercel Environment Variables
Set these in Vercel Dashboard → Project Settings → Environment Variables:
- [ ] `DATABASE_URL` = Supabase connection string (transaction pooler recommended)
- [ ] `SESSION_SECRET` = strong random string (not the local development value)
- [ ] `CORS_ORIGIN` = production frontend URL (e.g., `https://hood.vercel.app`)
- [ ] `FRONTEND_URL` = production frontend URL
- [ ] `NODE_ENV` = `production`

### 5. Deployment
- [ ] Connect GitHub repo `alishojaeix/hood` to Vercel
- [ ] Set build command: `npm run build`
- [ ] Set output directory: `dist`
- [ ] Deploy from main branch
- [ ] Verify deployment logs show no errors

## Post-Deployment Verification

### Public Website
- [ ] Homepage loads at production URL
- [ ] Navigation works
- [ ] Product listing loads
- [ ] Customer registration works
- [ ] Customer login works

### Admin Panel
- [ ] Admin login page loads at `/login`
- [ ] Admin login succeeds with `adminuser123` + existing password
- [ ] `sessionToken` cookie is set (HttpOnly)
- [ ] `/api/auth/me` returns 200 after login
- [ ] Admin dashboard loads without blank screen
- [ ] Admin session survives page refresh
- [ ] All admin sections load (products, categories, orders, customers, discounts, CMS, store settings, payment settings, inquiries)
- [ ] Admin logout works

### API Endpoints
- [ ] `/api/health` returns 200
- [ ] `/api/auth/admin-login` returns 200 for valid creds, 401 for invalid
- [ ] `/api/auth/me` returns 200 with valid cookie, 401 without
- [ ] `/api/auth/logout` returns 200
- [ ] `/api/categories` returns 200 for admin, 401 without auth
- [ ] `/api/products` returns 200
- [ ] `/api/orders` returns 200 for admin, 401 without auth
- [ ] `/api/customers` returns 200 for admin, 401 without auth
- [ ] `/api/discounts` returns 200 for admin, 401 without auth
- [ ] `/api/cms` returns 200 for admin, 401 without auth
- [ ] `/api/inquiries` returns 200 for admin, 401 without auth
- [ ] `/api/store-settings` returns 200 for admin, 401 without auth
- [ ] `/api/payment-settings` returns 200 for admin, 401 without auth

### Security
- [ ] Customer cannot access `/admin` routes
- [ ] Customer cannot call admin API endpoints (403)
- [ ] Rate limiting works (429 after 5 failed login attempts)
- [ ] No secrets exposed in frontend code or VITE variables
- [ ] No password hashes or JWTs in logs

## Rollback Procedure

If deployment fails:
1. Revert to previous Vercel deployment
2. Restore Supabase from pre-migration backup (if migration was applied)
3. Investigate error logs
4. Fix issues and redeploy

## Database Operations Intentionally NOT Executed

- Migration 005 (requires owner approval)
- Data import from local PG to Supabase (requires owner approval)
- Any destructive SQL against Supabase (never executed)
- Password changes (never executed)
- New administrator account creation (never executed)
