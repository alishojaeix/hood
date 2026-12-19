# DATABASE SETUP ? HOOD (Legacy / superseded)

**Project:** HOOD
**Database:** PostgreSQL (Supabase target)
**Migration files:** `server/migrations/001_initial.sql`, `server/migrations/002_password_reset_tokens.sql`
**Date:** 2026-12-18 (see `docs/HOOD_DATABASE_SETUP.md` for current production setup)

> This document contains older local setup notes. For current HOOD production/Vercel/Supabase guidance and accurate migration/table counts, use `docs/HOOD_DATABASE_SETUP.md`.

---

## 1. OVERVIEW

The ALIMODES application uses PostgreSQL as its primary database. The schema is defined in a single migration file (`server/migrations/001_initial.sql`) containing 20 normalized tables with UUID primary keys, foreign key constraints, indexes, check constraints, and `updated_at` triggers.

**Monetary values** are stored as integer cents to avoid floating-point errors.

---

## 2. PREREQUISITES

- PostgreSQL 14+ (or compatible)
- `pgcrypto` extension (for `gen_random_uuid()`)
- `uuid-ossp` extension (for `gen_random_uuid()`)
- `DATABASE_URL` environment variable configured
- `SESSION_SECRET` environment variable configured

---

## 3. DATABASE PROVIDER OPTIONS

Choose one of the following. Do not create paid accounts without explicit approval.

| Provider | Type | Notes |
|----------|------|-------|
| **Neon** | Serverless PostgreSQL | Free tier available, connection string provided in dashboard |
| **Supabase** | Managed PostgreSQL | Free tier available, includes `pgcrypto` |
| **Local PostgreSQL** | Self-hosted | Install PostgreSQL locally, create database manually |
| **Managed RDS** | AWS managed | Requires AWS account, production-oriented |
| **Existing database** | Your own | Verify it is empty or compatible before migration |

---

## 4. CREATING THE DATABASE

### Option A: Neon (serverless)

1. Create an account at neon.tech
2. Create a new project
3. Copy the connection string from the dashboard
4. Format: `postgresql://user:password@hostname.neon.tech/dbname?sslmode=require`

### Option B: Supabase

1. Create an account at supabase.com
2. Create a new project
3. Go to Settings → Database to copy the connection string
4. Format: `postgresql://postgres:password@hostname.supabase.co:5432/postgres`

### Option C: Local PostgreSQL

```bash
# Install PostgreSQL (Windows example)
# Create the database
createdb alimodes

# Connection string
DATABASE_URL="postgresql://postgres:password@localhost:5432/alimodes"
```

### Option D: Existing Database

1. Verify the database is empty or contains compatible data
2. Verify the `pgcrypto` and `uuid-ossp` extensions are available
3. Record the connection string

---

## 5. CONFIGURING ENVIRONMENT VARIABLES

Create a `.env` file in the `server/` directory (never commit this file):

```env
DATABASE_URL="postgresql://user:password@host:port/database"
SESSION_SECRET="your-strong-random-secret-here"
NODE_ENV=development
PORT=3001
```

**Never paste secrets into chat.** Generate secrets locally:

```bash
openssl rand -base64 64
```

---

## 6. RUNNING THE MIGRATION

### Migration file

`server/migrations/001_initial.sql` — 20 tables:

1. `users` — admin accounts with roles
2. `sessions` — session management
3. `categories` — product categories
4. `products` — product catalog
5. `product_images` — product image references
6. `customers` — customer records
7. `customer_addresses` — customer addresses
8. `orders` — order headers
9. `order_items` — order line items with price snapshots
10. `payments` — payment records
11. `payment_receipts` — receipt file metadata
12. `discount_codes` — discount codes
13. `discount_usage` — discount redemption tracking
14. `cms_content` — CMS content key-value store
15. `store_settings` — store settings key-value store
16. `payment_settings` — card-to-card payment configuration
17. `inquiries` — contact form submissions
18. `audit_logs` — administrative action log
19. Migration functions/triggers for `updated_at`

### Migration command

The `db:migrate` script in `package.json` runs the migration:

```bash
npm run db:migrate
```

**IMPORTANT:** Before running, you must:
1. Confirm the database identity (provider, name, environment)
2. Verify the database is new or contains compatible existing data
3. Approve migration execution
4. Have a backup strategy if the database contains existing data

### Manual migration execution

```bash
psql "$DATABASE_URL" -f server/migrations/001_initial.sql
```

---

## 7. MIGRATION HISTORY TRACKING

The current migration file does not include a schema migrations tracking table. Before executing against a real database, a migration runner should be implemented with:

1. A `schema_migrations` table to track applied migrations
2. Duplicate execution protection (check if migration already applied)
3. Transaction-safe execution
4. Clear migration logs (without secrets)

This is tracked as risk R10 in `docs/REMAINING_RISKS.md`.

---

## 8. CONNECTION POOLING

The backend uses `pg` connection pool with the following defaults:

- Max connections: 20
- Idle timeout: 30 seconds
- Connection timeout: 5 seconds

For serverless deployments (Vercel, etc.), consider using PgBouncer or a connection pooler to avoid exhausting database connections.

---

## 9. SSL REQUIREMENTS

- **Local development:** SSL typically not required
- **Neon/Supabase/managed:** SSL required (`sslmode=require`)
- **Production:** SSL always required

The `config/index.ts` enables SSL automatically when `NODE_ENV=production`.

---

## 10. NETWORK ACCESS

| Environment | Network Requirements |
|-------------|---------------------|
| Local development | PostgreSQL on localhost:5432 |
| Neon/Supabase | Outbound HTTPS to provider hostname |
| Managed RDS | Security group allowing backend IP |

---

## 11. HEALTH CHECK

The backend exposes a health endpoint at `GET /health` which returns:

```json
{ "status": "ok", "timestamp": "2026-12-17T...Z" }
```

Database connectivity is verified when the connection pool is initialized at server startup.

---

## 12. BACKUP AND RECOVERY

### Backup

```bash
pg_dump "$DATABASE_URL" > backup_$(date +%Y%m%d_%H%M%S).sql
```

### Restore

```bash
psql "$DATABASE_URL" < backup_file.sql
```

### Strategy

- Automated daily backups (provider-dependent)
- Backup before any migration
- Test restore procedure periodically
- Retain backups for at least 30 days

---

## 13. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| No PostgreSQL instance | Provision database, obtain `DATABASE_URL` |
| `SESSION_SECRET` not set | Generate strong secret, add to `.env` |
| Migration not approved | User approval required before running |
| Database identity unknown | Confirm provider, new vs existing, dev vs production |

---

## 14. NEXT STEPS

1. User selects database provider and provisions instance
2. User provides `DATABASE_URL` and `SESSION_SECRET` securely
3. User approves migration execution
4. Run `npm run db:migrate` against the database
5. Verify migration applied successfully
6. Backend can then store and retrieve persistent data
