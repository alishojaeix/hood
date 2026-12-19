# HOOD DATABASE SETUP — Supabase PostgreSQL

**Project:** HOOD  
**Database target:** Supabase PostgreSQL (`hood-production`, HOOD org)  
**Migration files:** `server/migrations/001_initial.sql`, `server/migrations/002_password_reset_tokens.sql`  
**Date:** 2026-12-18 (updated for production-readiness audit)

---

## 1. Overview

HOOD uses PostgreSQL. Schema is defined by SQL migrations in `server/migrations/`.

- **No production Supabase DB was provisioned or connected during this audit.**
- **No migrations were executed during this audit.**
- Migration execution requires explicit user approval and confirmation that the target DB is the correct HOOD database.

### Table count (actual)

| Source | Count |
|--------|------:|
| `001_initial.sql` app tables | 18 |
| `002_password_reset_tokens.sql` app tables | 1 |
| **App tables total** | **19** |
| `schema_migrations` (created by migration runner) | 1 |
| **Total DB tables after migration run** | **20** |

Monetary values are stored as integer cents.

---

## 2. Prerequisites

- Supabase project `hood-production` in HOOD org (separate from ALIMODES)
- `DATABASE_URL` (secret) configured locally/Vercel as appropriate
- `SESSION_SECRET` configured for app runtime
- Node.js deps installed (`npm install`)

---

## 3. Supabase Project Setup (Manual)

1. Create Supabase organization **HOOD** (if not already created).
2. Create project **hood-production**.
3. Choose region closest to Vercel/backend users.
4. Save the DB password securely (password manager / secret store), not in git/chat.
5. Copy connection string(s) from Supabase Dashboard → Settings → Database.

### Connection type guidance (important for Vercel)

| Use case | Recommended Supabase connection | Why |
|----------|----------------------------------|-----|
| Vercel serverless runtime (`api/index.ts`) | **Transaction pooler** (pgBouncer) | Better for short-lived serverless connections; HOOD uses small pool (`DB_POOL_MAX` default 1 on Vercel) |
| Local long-running server / admin scripts | Direct or Session pooler | Simple and stable for persistent processes |
| Migrations / schema changes | **Direct** (preferred) or Session | Avoid transaction-pooler limitations for migration/admin SQL workflows |

Notes:
- HOOD currently uses `pg` `Pool` with SSL auto-detection (`server/utils/db.ts`).
- Keep `DB_POOL_MAX=1` (or unset on Vercel) unless you have a clear connection-budget reason.
- Do not use ALIMODES DB credentials/URLs.

---

## 4. Environment Variables

Create `server/.env` locally (never commit). For Vercel, set env vars in dashboard.

Minimum required:
```env
DATABASE_URL="postgresql://<user>:<password>@<host>:<port>/<db>"
SESSION_SECRET="<long-random-secret>"
```

Recommended for Vercel production (same-origin app):
```env
NODE_ENV=production
FRONTEND_URL="https://<your-domain>"
CORS_ORIGIN="https://<your-domain>"
DB_POOL_MAX=1
UPLOAD_DIR="/tmp/hood-uploads"   # ephemeral on Vercel; durable storage not configured
```

Security rules:
- Never commit `.env` files or secrets.
- Never put `DATABASE_URL` / `SESSION_SECRET` in `VITE_*` frontend vars.
- Generate `SESSION_SECRET` locally (e.g. `openssl rand -base64 64`).

---

## 5. Migration Files (Current Repo)

| File | Purpose | App tables |
|------|---------|-----------:|
| `server/migrations/001_initial.sql` | Core schema | 18 |
| `server/migrations/002_password_reset_tokens.sql` | Password reset tokens | 1 |

### `001_initial.sql` tables (18)
1. `users`
2. `sessions`
3. `categories`
4. `products`
5. `product_images`
6. `customers`
7. `customer_addresses`
8. `orders`
9. `order_items`
10. `payments`
11. `payment_receipts`
12. `discount_codes`
13. `discount_usage`
14. `cms_content`
15. `store_settings`
16. `payment_settings`
17. `inquiries`
18. `audit_logs`

### `002_password_reset_tokens.sql` table (1)
19. `password_reset_tokens`

### Runner-created table
- `schema_migrations` (tracks applied versions)

---

## 6. Migration Runner (Implemented)

The migration runner is implemented in `server/utils/migrationRunner.ts` and exposed via package scripts:

```bash
npm run db:migrate:status   # show applied/pending migrations
npm run db:migrate          # apply pending migrations
```

Behavior (from code):
- Uses PostgreSQL advisory lock (`pg_advisory_lock`) to prevent concurrent runners
- Creates `schema_migrations` if missing
- Reads `*.sql` files from `server/migrations/` in sorted order
- Applies pending migrations in transactions (`BEGIN`/`COMMIT`, rollback on failure)
- Records applied version in `schema_migrations`

**Caution:** migration SQL files are mostly non-idempotent `CREATE TABLE` statements (no `IF NOT EXISTS` / no down migrations). Do not rerun blindly against unknown DB state.

---

## 7. Pre-Migration Safety Checklist (MANDATORY)

Before running migrations on any non-local/shared/prod DB:
- [ ] Confirm target is the **HOOD** Supabase project (not ALIMODES)
- [ ] Confirm environment (`development` / `preview` / `production`)
- [ ] Confirm DB is empty/new or inspect existing tables/data
- [ ] Backup/export if any data exists
- [ ] Confirm `DATABASE_URL` points to the intended DB
- [ ] Get explicit user approval to execute migrations
- [ ] Run `npm run db:migrate:status` first

**No migration was executed by this audit.**

---

## 8. Verification After Migration (Manual)

```bash
npm run db:migrate:status
```

Then verify API health (local or deployed):
- Local: `http://localhost:3001/api/health`
- Vercel: `https://<your-domain>/api/health`

Expected health response shape (when DB connected): includes `status: "ok"`, `database: "connected"`, and `migrations` array.

Also verify in Supabase SQL editor:
- 19 app tables + `schema_migrations` exist
- no unexpected tables/data from other projects

---

## 9. Admin Bootstrap (Manual, Required)

There is **no seed script and no admin bootstrap endpoint**.

After migrations, create the first admin user manually (approved DB action only). Requirements:
- `users.email` unique
- `users.password_hash` must be a bcrypt hash (cost aligned with app, default 12)
- `users.role` should be `super_admin` for initial bootstrap
- `users.is_active = true`

Do **not** store plaintext passwords in SQL files, chat logs, or git.

---

## 10. Backup / Restore Notes

- Use Supabase backups/PITR features where available (plan-dependent).
- Before migration or destructive admin actions, take a backup/export.
- Manual export example (run locally with trusted credentials): `pg_dump "$DATABASE_URL" > backup_YYYYMMDD_HHMMSS.sql`
- Restore is environment-specific; validate on non-production first when possible.

---

## 11. Known DB/Deployment Limitations

- No production DB provisioning/connection verified in this environment.
- No migration execution performed.
- No admin seed/bootstrap automation.
- Runtime schema assumes app-managed access patterns; no Supabase RLS policies are defined in migrations.
- Upload metadata tables exist, but file binary storage is local/ephemeral on Vercel unless moved to Supabase Storage/S3.
