# HOOD — Final Production Audit

## 1. Project Architecture

**Stack:** Vite 8 + React 19 frontend, Express 4 backend, Node.js, PostgreSQL
**Frontend:** Port 3000 (dev), static build for production
**Backend:** Port 3001 (dev), Vercel serverless via `api/index.ts`
**Database:** Local PostgreSQL (port 5432) or Supabase pooler
**Authentication:** JWT via HttpOnly `sessionToken` cookie, bcrypt password hashing
**Authorization:** Role-based (super_admin, customer, administrator, editor, support)
**Interface:** Persian language, RTL layout

### Routes

| Route | Method | Auth | Role | Description |
|-------|--------|------|------|-------------|
| `/api/auth/login` | POST | Public | — | Customer login |
| `/api/auth/admin-login` | POST | Public | — | Admin login |
| `/api/auth/register` | POST | Public | — | Customer registration |
| `/api/auth/logout` | POST | Session | Any | Logout |
| `/api/auth/me` | GET | Session | Any | Current user |
| `/api/categories` | GET | Session | super_admin | List categories |
| `/api/categories` | POST | Session | super_admin | Create category |
| `/api/categories/:id` | PUT | Session | super_admin | Update category |
| `/api/categories/:id` | DELETE | Session | super_admin | Delete category |
| `/api/products` | GET | Public/Session | Any | List products |
| `/api/products` | POST | Session | super_admin | Create product |
| `/api/products/:id` | PUT | Session | super_admin | Update product |
| `/api/products/:id` | DELETE | Session | super_admin | Delete product |
| `/api/orders` | GET | Session | super_admin | List orders |
| `/api/orders/:id/status` | PATCH | Session | super_admin | Update order status |
| `/api/customers` | GET | Session | super_admin | List customers |
| `/api/customers/:id` | PATCH | Session | super_admin | Update customer |
| `/api/customers/:id/block` | PATCH | Session | super_admin | Block/unblock customer |
| `/api/discounts` | GET | Session | super_admin | List discounts |
| `/api/discounts` | POST | Session | super_admin | Create discount |
| `/api/discounts/:id` | PUT | Session | super_admin | Update discount |
| `/api/discounts/:id` | DELETE | Session | super_admin | Delete discount |
| `/api/cms` | GET | Session | super_admin | CMS content |
| `/api/cms/bulk` | PUT | Session | super_admin | Bulk CMS update |
| `/api/store-settings` | GET | Session | super_admin | Store settings |
| `/api/store-settings/bulk` | PUT | Session | super_admin | Bulk store settings |
| `/api/payment-settings` | GET | Session | super_admin | Payment settings |
| `/api/payment-settings` | PUT | Session | super_admin | Update payment settings |
| `/api/payments` | POST | Session | Any | Create payment request |
| `/api/payments/verify/:reference` | POST | Session | Any | Verify payment |
| `/api/payments/status/:orderId` | GET | Session | Any | Payment status |
| `/api/payments/receipts/:orderId` | POST | Session | Any | Upload receipt |
| `/api/payments/receipts/:receiptId` | POST | Session | super_admin | Verify receipt |
| `/api/inquiries` | GET | Session | super_admin | List inquiries |
| `/api/inquiries` | POST | Public | — | Submit inquiry |
| `/api/health` | GET | Public | — | Health check |

### Migrations

| Version | File | Status (Local) | Status (Supabase) |
|---------|------|---------------|-------------------|
| 001 | `001_initial.sql` | Applied | Applied |
| 002 | `002_password_reset_tokens.sql` | Applied | Applied |
| 003 | `003_add_username_to_users.sql` | Applied | Applied |
| 004 | `004_add_session_version.sql` | Applied | Applied |
| 005 | `005_add_customer_role.sql` | **PENDING** | **PENDING** |

Migration 005 adds `customer` to the role CHECK constraint and changes default role to `customer`. Required for customer registration.

---

## 2. Working Components

- Frontend UI (Persian, RTL) — all admin pages render correctly
- Admin layout with sidebar navigation
- Protected route with `super_admin` role check
- Auth context with login/adminLogin/register/logout/checkAuth
- API client with `credentials: 'include'` and CSRF token support
- Store context with data fetching for all admin sections
- All 20 database tables with matching schema on local and Supabase
- 14 foreign keys, 20 primary keys, 11 unique constraints, 75 indexes
- Rate limiting (5 auth attempts per 15 min, 100 general per 15 min)
- CSRF protection on state-changing routes
- Helmet security headers
- CORS with credentials support

## 3. Broken Components

| Component | Issue | Impact |
|-----------|-------|--------|
| `.env` DATABASE_URL | Points to empty Supabase pooler (`aws-0-us-west-2.pooler.supabase.com`) | All API endpoints return 500 — no application data in Supabase |
| `.env` VITE_API_URL | Was `http://localhost:3001/api` (cross-origin) | Cookie auth fails cross-origin (sameSite=strict) |
| `tsconfig.json` | `"types": ["vite/client"]` | Vercel TS2688 build error |
| Migration 005 | Pending on both databases | Customer registration blocked by role CHECK constraint |
| Supabase database | Empty (0 users, 0 products) | Production cannot function without data migration |

## 4. Security Weaknesses

- No request logging middleware (diagnostics difficult)
- Error responses lacked requestId for tracing
- Migration 005 not applied — customer role not in CHECK constraint
- Production DATABASE_URL points to empty Supabase database

## 5. Deployment Risks

- Vercel production needs Supabase DATABASE_URL configured
- Vercel production needs SESSION_SECRET, CORS_ORIGIN, FRONTEND_URL configured
- Migration 005 must be applied before production can support customer registration
- Data migration from local PG to Supabase required (owner approval needed)
- No production backup strategy documented

## 6. Missing Environment Variables

| Variable | Local Dev | Vercel Production | Status |
|----------|-----------|-------------------|--------|
| DATABASE_URL | Local PG (set) | Supabase (required) | MISSING in production |
| SESSION_SECRET | Set | Required | MISSING in production |
| CORS_ORIGIN | localhost:3000 | Production domain | MISSING in production |
| FRONTEND_URL | localhost:3000 | Production domain | MISSING in production |
| VITE_API_URL | /api (set) | /api (recommended) | Set locally |

## 7. Database Dependencies

- `users` table: 1 super_admin account (`adminuser123`), bcrypt `$2b$12$` hash
- `products` table: 1 product
- `audit_logs` table: 32 records locally, 2 in Supabase (different UUIDs, no PK conflict)
- `schema_migrations`: 001–004 applied, 005 pending on both
- `schema_migrations` excluded from data import (migration runner handles it)

## 8. Required Corrections

1. **`.env`** — DATABASE_URL to local PG for development; production needs Supabase URL from owner
2. **`.env`** — VITE_API_URL to `/api` (same-origin via Vite proxy)
3. **`tsconfig.json`** — Remove `vite/client` types (fixes Vercel TS2688)
4. **`src/vite-env.d.ts`** — Create Vite type declarations
5. **`server/middleware/requestLogger.ts`** — Create safe diagnostic logging
6. **`server/middleware/errorHandler.ts`** — Add requestId to error responses
7. **`server/index.ts`** — Add requestLogger middleware
8. **Migration 005** — Apply to Supabase (owner approval required)
9. **Data migration** — Restore local backup to Supabase (owner approval required)
10. **Vercel env vars** — DATABASE_URL, SESSION_SECRET, CORS_ORIGIN, FRONTEND_URL

---

## 9. Files Changed (Already Applied)

| File | Change | Reason |
|------|--------|--------|
| `.env` | DATABASE_URL → local PG; VITE_API_URL → `/api` | Local dev works with real data; same-origin cookie auth |
| `tsconfig.json` | Removed `"types": ["vite/client"]` | Fixes Vercel TS2688 build error |
| `src/vite-env.d.ts` | Created | Vite type declarations for `import.meta.env` |
| `server/middleware/requestLogger.ts` | Created | Safe diagnostic logging (no secrets/passwords/JWTs) |
| `server/middleware/errorHandler.ts` | Added requestId to responses | Error traceability |
| `server/index.ts` | Added requestLogger middleware | Request logging for all API endpoints |

## 10. Build and Test Results

| Command | Result |
|---------|--------|
| `npm run lint` (`tsc --noEmit`) | PASS — no TypeScript errors |
| `npm test` (vitest) | PASS — 109 tests, 7 files |
| `npm run build` (vite build) | PASS — 815ms |

## 11. Remaining Owner Actions

1. **Rotate Supabase password** (previously exposed in conversation)
2. **Provide Supabase DATABASE_URL** for Vercel production environment variables
3. **Take pre-migration Supabase backup** before any changes
4. **Apply migration 005** to Supabase (adds `customer` role to CHECK constraint)
5. **Migrate data from local PG to Supabase** (restore verified backup)
6. **Configure Vercel environment variables**: DATABASE_URL, SESSION_SECRET, CORS_ORIGIN, FRONTEND_URL
7. **Deploy to Vercel**
8. **Verify admin login** with existing `adminuser123` credentials against production Supabase

## 12. Final Status

**LOCAL VERIFIED — PRODUCTION PENDING**

Local development is fully functional with local PostgreSQL. All endpoints return correct statuses (no 500s), all 109 tests pass, TypeScript and build succeed. Production deployment on Vercel with Supabase requires owner action for database credentials, migration 005, data migration, and environment variable configuration.
