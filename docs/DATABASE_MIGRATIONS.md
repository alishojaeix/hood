# DATABASE MIGRATIONS — HOOD

**Project:** HOOD  
**Migration files:** `server/migrations/001_initial.sql`, `server/migrations/002_password_reset_tokens.sql`  
**Date:** 2026-12-18 (updated for production-readiness audit)

---

## 1. Overview

HOOD schema changes are tracked as SQL files in `server/migrations/`. The migration runner is implemented in `server/utils/migrationRunner.ts`.

**Status:** migrations exist in repo; **no production migration was executed during this audit**.

## 2. Migration Files

| File | Description | App tables | Status |
|------|-------------|-----------:|--------|
| `server/migrations/001_initial.sql` | Initial schema | 18 | Present, not executed by audit |
| `server/migrations/002_password_reset_tokens.sql` | Password reset tokens | 1 | Present, not executed by audit |

`schema_migrations` is created by the runner when migrations are applied.

## 3. Table Inventory (Actual)

### `001_initial.sql` (18)
`users`, `sessions`, `categories`, `products`, `product_images`, `customers`, `customer_addresses`, `orders`, `order_items`, `payments`, `payment_receipts`, `discount_codes`, `discount_usage`, `cms_content`, `store_settings`, `payment_settings`, `inquiries`, `audit_logs`

### `002_password_reset_tokens.sql` (1)
`password_reset_tokens`

### Runner metadata table (1)
`schema_migrations`

**Total after successful migration:** 20 tables (19 app + 1 metadata).

## 4. Migration Runner Behavior

Commands:
```bash
npm run db:migrate:status
npm run db:migrate
```

Runner behavior (`server/utils/migrationRunner.ts`):
- Acquires PostgreSQL advisory lock (`pg_advisory_lock`) to prevent concurrent runs.
- Ensures `schema_migrations` exists.
- Reads `.sql` migration files sorted by filename.
- Applies each pending migration inside a transaction.
- Records applied version after commit.
- Rolls back a migration transaction on error.

## 5. Safety Rules

- Never modify an applied migration in place; create a new migration.
- Never run migrations against an unknown database.
- Never run production migrations without explicit user approval.
- Confirm target is the HOOD Supabase project (not ALIMODES) before execution.
- Backup/export before applying migrations to any DB with existing data.
- Migrations are forward-only; no down migrations are defined.

## 6. Known Caveats

- SQL files are not idempotent (`CREATE TABLE` without `IF NOT EXISTS`).
- No admin seed/bootstrap migration exists.
- No RLS policies are defined in migrations.
- Vercel serverless runtime should use appropriate Supabase pooler settings; use direct/session connection for migration execution when needed.

## 7. Execution Checklist (Manual)

- [ ] `DATABASE_URL` points to intended HOOD DB
- [ ] `SESSION_SECRET` configured (app runtime)
- [ ] Target DB identity/environment confirmed
- [ ] Backup/export taken if needed
- [ ] User approval obtained
- [ ] `npm run db:migrate:status` reviewed
- [ ] `npm run db:migrate` executed
- [ ] `/api/health` shows connected DB and migrations
