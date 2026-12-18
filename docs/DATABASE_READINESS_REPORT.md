# DATABASE READINESS REPORT — HOOD

**Project:** HOOD  
**Date:** 2026-12-18  
**Phase:** B — Database Readiness Verification  
**Preferred Database:** Supabase PostgreSQL

---

## 1. Executive Summary

The HOOD backend is code-ready for PostgreSQL integration. Two migration files define a 21-table normalized schema. The `pg` (node-postgres) connection pool is configured with SSL support for production. The migration runner provides history tracking, duplicate prevention, and transaction-safe execution. **No database has been provisioned or connected to.** The `DATABASE_URL` environment variable is not configured.

**Readiness: CODE-READY (not database-tested)**

---

## 2. Database Architecture

| Component | Technology | Status |
|-----------|-----------|--------|
| Database | PostgreSQL (Supabase preferred) | Not provisioned |
| Driver | `pg` / node-postgres v8.23.1 | Installed |
| Connection pool | `pg.Pool` (max 20, idle 30s, timeout 5s) | Configured |
| SSL | Enabled in production (`rejectUnauthorized: false`) | Configured |
| Migrations | 2 SQL files in `server/migrations/` | Created, not executed |
| Migration runner | `server/utils/migrationRunner.ts` | Implemented |
| Health check | `GET /health` endpoint | Implemented |

---

## 3. PostgreSQL Compatibility

Migration 001 (`server/migrations/001_initial.sql`) and Migration 002 (`server/migrations/002_password_reset_tokens.sql`) were reviewed for PostgreSQL/Supabase compatibility.

| Feature | Usage | PostgreSQL Compatible | Supabase Compatible |
|---------|-------|----------------------|---------------------|
| `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"` | UUID generation | ✓ Yes | ✓ Yes (available by default) |
| `CREATE EXTENSION IF NOT EXISTS "pgcrypto"` | `gen_random_uuid()` | ✓ Yes | ✓ Yes (available by default) |
| `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Primary keys | ✓ Yes | ✓ Yes |
| `TIMESTAMP WITH TIME ZONE` | Timestamps | ✓ Yes | ✓ Yes |
| `JSONB` | audit_logs.old_values/new_values, payments.raw_callback, order_items.snapshot_data | ✓ Yes | ✓ Yes |
| `CHECK` constraints | Role, status, monetary values | ✓ Yes | ✓ Yes |
| `UNIQUE` constraints | email, slug, sku, order_number, idempotency_key, code | ✓ Yes | ✓ Yes |
| `FOREIGN KEY` with `ON DELETE CASCADE/SET NULL` | Referential integrity | ✓ Yes | ✓ Yes |
| `plpgsql` triggers for `updated_at` | Automatic timestamp updates | ✓ Yes | ✓ Yes |
| `CREATE OR REPLACE FUNCTION` | Trigger function | ✓ Yes | ✓ Yes |

**All DDL statements are transaction-compatible in PostgreSQL.** DDL is transactional in PostgreSQL, so running migrations inside `BEGIN`/`COMMIT` is safe.

---

## 4. Migration Analysis

### Migration Runner (`server/utils/migrationRunner.ts`)

| Feature | Implementation | Status |
|---------|---------------|--------|
| Migration discovery | Reads `.sql` files from `server/migrations/`, sorted alphabetically | ✓ Implemented |
| Migration ordering | Alphabetical sort (001_initial.sql, 002_password_reset_tokens.sql) | ✓ Implemented |
| Migration history tracking | `schema_migrations` table (version, applied_at) | ✓ Implemented (created on first run) |
| Duplicate prevention | Filters out already-applied versions before running | ✓ Implemented |
| Transaction boundaries | Each migration file wrapped in `BEGIN`/`COMMIT` | ✓ Implemented |
| Partial failure handling | `ROLLBACK` on error, error re-thrown | ✓ Implemented |
| Rollback behavior | No down migrations. Forward-only. | ⚠️ No rollback support |
| Concurrent execution | No locking mechanism. Two instances could conflict. | ⚠️ Not protected |
| Idempotency | Yes — checks `schema_migrations` before applying | ✓ Implemented |
| Failure reporting | Throws error with message | ✓ Implemented |

### Migration Safety Assessment

| Migration | Transaction-safe | DDL in transaction | Extension creation | Risk Level |
|-----------|-----------------|-------------------|-------------------|------------|
| 001_initial.sql | ✓ Yes | ✓ Yes | ✓ `CREATE EXTENSION IF NOT EXISTS` | Low |
| 002_password_reset_tokens.sql | ✓ Yes | ✓ Yes | None | Low |

**Important note:** `CREATE EXTENSION` inside a transaction is supported by PostgreSQL. All DDL statements in both migrations are transactional.

### Concurrency Risk

The migration runner does not implement advisory locks or row-level locking on `schema_migrations`. If two deployment instances run `npm run db:migrate` simultaneously, both could detect the same pending migrations and attempt to apply them. The second would fail on `CREATE TABLE ... already exists`, but the transaction would roll back cleanly. This is a minor risk for single-instance deployments.

---

## 5. Schema Inventory

Migration 001 — 20 tables:

| Table | Primary Key | Rows Indexed | Foreign Keys |
|-------|-------------|--------------|--------------|
| users | UUID | email, role | — |
| sessions | UUID | user_id, token_hash, expires_at | users (CASCADE) |
| categories | UUID | slug, active | — |
| products | UUID | category_id, slug, status, featured, bestseller, is_new, sku | categories (SET NULL) |
| product_images | UUID | product_id | products (CASCADE) |
| customers | UUID | email, phone, status | — |
| customer_addresses | UUID | customer_id | customers (CASCADE) |
| orders | UUID | order_number, customer_id, payment_status, order_status, created_at, idempotency_key | customers (SET NULL) |
| order_items | UUID | order_id, product_id | orders (CASCADE), products (SET NULL) |
| payments | UUID | order_id, provider_reference, status | orders (CASCADE) |
| payment_receipts | UUID | order_id | orders (CASCADE), users (SET NULL) |
| discount_codes | UUID | code, status | — |
| discount_usage | UUID | discount_code_id, order_id | discount_codes (CASCADE), orders (CASCADE) |
| cms_content | UUID | (section, key) | — |
| store_settings | UUID | key | — |
| payment_settings | UUID | — | — |
| inquiries | UUID | created_at | — |
| audit_logs | UUID | actor_id, (entity_type, entity_id), created_at | users (SET NULL) |
| schema_migrations | UUID | version | — (created by runner) |

Migration 002 — 1 table:

| Table | Primary Key | Foreign Keys |
|-------|-------------|--------------|
| password_reset_tokens | UUID | users (CASCADE) |

### Monetary Values

All monetary values stored as **integer cents**:
- `price_cents`, `discount_price_cents` (products)
- `subtotal_cents`, `discount_cents`, `total_cents` (orders)
- `unit_price_cents` (order_items)
- `amount_cents` (payments)
- `value_cents`, `max_discount_cents`, `min_purchase_cents` (discount_codes)
- `total_spent_cents` (customers)

---

## 6. Schema-to-Code Consistency

### Backend Types (`server/types.ts`) vs SQL Schema

| Entity | Type File | Schema Match | Notes |
|--------|-----------|-------------|-------|
| User | server/types.ts | ✓ Partial | All fields present, but camelCase vs snake_case naming mismatch at runtime |
| Product | server/types.ts | ✓ Partial | Same naming mismatch |
| Order | server/types.ts | ✓ Partial | Same naming mismatch |
| Customer | server/types.ts | ✓ Partial | Same naming mismatch |
| DiscountCode | server/types.ts | ⚠️ Partial | Missing from server/types.ts (only in frontend) |

### ⚠️ CRITICAL: Snake_case vs CamelCase Runtime Mismatch

**Database columns use snake_case** (e.g., `category_id`, `price_cents`, `created_at`, `discount_price_cents`).

**TypeScript interfaces use camelCase** (e.g., `categoryId`, `priceCents`, `createdAt`, `discountPriceCents`).

**Repositories use `SELECT *`** and return raw `result.rows` directly without property name transformation.

**Result:** At runtime, database rows have snake_case keys, but TypeScript interfaces declare camelCase keys. TypeScript compiles because it trusts the interface declarations, but runtime property access will fail (e.g., `product.priceCents` is `undefined` because the DB row has `product.price_cents`).

**Affected files:** All repositories (`userRepository.ts`, `productRepository.ts`, `orderRepository.ts`, `customerRepository.ts`), all controllers, all API responses.

### Frontend Types (`src/types.ts`) vs Backend Types (`server/types.ts`)

Major structural differences:

| Field | Frontend Type | Backend Type | Match |
|-------|--------------|--------------|-------|
| Product.price | `number` | `priceCents: number` | ❌ Different name/semantics |
| Product.discountPrice | `number \| null` | `discountPriceCents?: number` | ❌ Different name |
| Product.category | `string` | `categoryId?: string` | ❌ Different name/semantics |
| Product.mainImage | `string` | `mainImageUrl?: string` | ❌ Different name |
| Product.gallery | `string[]` | Not in backend type | ❌ Missing |
| Order.amount | `number` | `totalCents: number` | ❌ Different name/semantics |
| Order.date / time | `string` | `createdAt` / `updatedAt` | ❌ Different structure |
| Customer.totalSpent | `number` | `totalSpentCents: number` | ❌ Different name |
| Customer.initials | `string` | Not in backend type | ❌ Missing |
| Customer.addresses | `string[]` | Not in backend type | ❌ Missing |
| Customer.recentOrderIds | array | Not in backend type | ❌ Missing |

**Result:** The frontend API client (`src/services/api.ts`) imports from frontend `../types`, but the backend returns backend `server/types.ts` shapes. Property names and semantics do not align. Data returned from the API will not match frontend expectations without a transformation layer.

**Affected files:** `src/services/api.ts`, `src/context/StoreContext.tsx`, all frontend pages that consume API data.

---

## 7. Security Findings (Database-Related)

| Finding | Severity | Status |
|---------|----------|--------|
| Password hashing (bcrypt cost 12) | — | VERIFIED (code) |
| Password stored as hash, not plain text | — | VERIFIED (code) |
| Session token storage | — | VERIFIED (code) |
| SQL injection prevention (parameterized queries via `$1`, `$2`) | — | VERIFIED (code) |
| Password reset token hashing (SHA-256) | — | VERIFIED (code) |
| Password reset token expiration (1 hour) | — | VERIFIED (code) |
| Password reset single-use enforcement | — | VERIFIED (code) |
| Audit logging for sensitive actions | — | VERIFIED (code) |
| Role-based access control on admin routes | — | VERIFIED (code) |
| Rate limiting on auth endpoints | — | VERIFIED (code) |

---

## 8. Dependency Audit

`npm audit --omit=dev` — **0 vulnerabilities found.**

| Dependency | Purpose | Runtime |
|-----------|---------|---------|
| pg | PostgreSQL client | Yes |
| bcryptjs | Password hashing | Yes |
| jsonwebtoken | JWT tokens | Yes |
| express | Web framework | Yes |
| cors | CORS middleware | Yes |
| helmet | Security headers | Yes |
| express-rate-limit | Rate limiting | Yes |
| cookie-parser | Cookie parsing | Yes |
| multer | File uploads | Yes |
| dotenv | Environment loading | Yes |
| uuid | UUID generation | Yes |

---

## 9. Test Results

| Check | Command | Result |
|-------|---------|--------|
| TypeScript | `tsc --noEmit` | PASSES |
| Frontend build | `vite build` | PASSES (484.71 kB JS, 47.45 kB CSS) |
| Unit tests | `vitest run` | 36 passed, 0 failed |
| Dependency audit | `npm audit --omit=dev` | 0 vulnerabilities |

**Tests requiring database (NOT run):**
- Backend integration tests with Supertest (no PostgreSQL instance)
- E2E tests with Playwright (no browser available)

---

## 10. Deployment Compatibility

### Frontend (Vercel)
- Build command: `npm run build`
- Output directory: `dist/`
- Environment: `VITE_API_BASE_URL`
- Compatible with Vercel static hosting ✓

### Backend (Persistent Node.js)
- Entry point: `server/index.ts`
- Port: 3001 (configurable via `PORT`)
- Health check: `GET /health`
- Graceful shutdown: SIGTERM/SIGINT handlers
- Compatible with persistent Node.js hosting ✓
- **NOT** compatible with serverless (Vercel functions) without adaptation

### Database (Supabase)
- Driver: `pg` (node-postgres)
- Connection string: `DATABASE_URL`
- SSL: Required in production
- Supabase offers Direct Connection, Session Pooler, Transaction Pooler

---

## 11. Supabase Compatibility

| Concern | Assessment | Recommendation |
|---------|-----------|----------------|
| Extensions (uuid-ossp, pgcrypto) | Available by default in Supabase | ✓ Compatible |
| gen_random_uuid() | Supported | ✓ Compatible |
| JSONB | Supported | ✓ Compatible |
| Triggers/plpgsql | Supported | ✓ Compatible |
| Direct connection (port 5432) | Supported, may have connectivity limits | ✓ Recommended for persistent backend |
| Session Pooler (port 5432) | Supported, session-level pooling | ✓ Recommended |
| Transaction Pooler (port 6543) | Supported, but **NOT compatible with prepared statements** | ⚠️ Use with caution — `pg` may use prepared statements |

**Connection strategy recommendation:** Use **Direct Connection** or **Session Pooler** for the persistent Express backend. Avoid Transaction Pooler unless prepared statement usage in `pg` is confirmed compatible.

---

## 12. Known Risks

| ID | Risk | Severity | Mitigation |
|----|------|----------|------------|
| DB-01 | No database provisioned | CRITICAL | Provision Supabase PostgreSQL, configure `DATABASE_URL` |
| DB-02 | `SESSION_SECRET` not configured | CRITICAL | Generate strong secret, add to `.env` |
| DB-03 | Snake_case/camelCase runtime mismatch | HIGH | Add property name transformation layer |
| DB-04 | Frontend/backend type structural mismatch | HIGH | Align types or add transformation layer |
| DB-05 | Migration concurrency (no locking) | MEDIUM | Single-instance deployment or advisory lock |
| DB-06 | Transaction Pooler incompatibility with `pg` prepared statements | MEDIUM | Use Direct or Session Pooler |
| DB-07 | No migration executed (untested against real DB) | HIGH | Run migrations after database provisioning and user approval |

---

## 13. Evidence References

- `server/migrations/001_initial.sql` — 20-table schema
- `server/migrations/002_password_reset_tokens.sql` — password reset table
- `server/utils/db.ts` — Connection pool configuration
- `server/utils/migrationRunner.ts` — Migration runner implementation
- `server/config/index.ts` — Environment validation
- `server/.env.example` — Environment variable template
- `server/types/index.ts` — TypeScript type definitions
- `server/repositories/*.ts` — Repository SQL queries
- `npm audit --omit=dev` — 0 vulnerabilities
- `npm run test` — 36 tests passing
- `npm run build` — Production build passing
- `node node_modules/typescript/lib/tsc.js --noEmit` — TypeScript passing
