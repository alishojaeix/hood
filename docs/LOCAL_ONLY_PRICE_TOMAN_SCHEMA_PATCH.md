# Local-Only Price Toman Schema Patch

## 1. Purpose of the Patch

This document records a local-only schema correction for the HOOD ecommerce project's PostgreSQL database (`hood`, localhost:5432).

The application code expects the `products` table to contain `price_toman` and `discount_price_toman` columns. The existing local schema was missing these columns, causing `POST /api/products` to fail with:

```
column "price_toman" of relation "products" does not exist
```

This patch adds the missing columns so the Super Admin can create and save products priced in Iranian Toman (e.g. Halden Peaks Residences at 30,000,000 Toman) with no cents conversion.

## 2. Root Cause

The application code (product controller, repository, base repository, API mappers) already maps `price` / `discountPrice` from the API payload to `priceToman` / `discountPriceToman`, which are converted to snake_case (`price_toman` / `discount_price_toman`) for SQL INSERT/UPDATE by `baseRepository`. The API response mapper reads `priceToman` / `discountPriceToman` from the row and exposes them as `price` / `discountPrice`.

However, the local `products` table only had `price_cents` and `discount_price_cents` columns. Migration 014 (which would rename `_cents` → `_toman` and divide by 100) was never applied locally. The application was not modified to write to `price_cents`; it writes to `price_toman`. The missing column caused PostgreSQL to reject the INSERT.

## 3. Exact SQL

```sql
BEGIN;

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS price_toman BIGINT NOT NULL DEFAULT 0;

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS discount_price_toman BIGINT NULL;

COMMIT;
```

Executed via a direct `pg` Pool connection to `postgresql://postgres@localhost:5432/hood` on `127.0.0.1:5432`.

## 4. Target Database Identity Restrictions

- Database: `hood`
- Host: `127.0.0.1` (localhost)
- Port: `5432`
- Connection source: root `.env` `DATABASE_URL`, loaded by `dotenv` in `server/config/index.ts`
- Connection pool: `server/utils/db.ts` `pool` (localhost-specific config path)
- STRICTLY FORBIDDEN: Production, Supabase, Vercel, any remote connection

## 5. Expected Schema After Execution

| Column | Data type | Nullable | Default | Result |
|---|---|---|---|---|
| `price_toman` | BIGINT | NO | 0 | Added |
| `discount_price_toman` | BIGINT | YES | NULL | Added |
| `price_cents` | BIGINT | NO | 0 | Preserved (unchanged) |
| `discount_price_cents` | BIGINT | YES | NULL | Preserved (unchanged) |

## 6. Explanation of Preserved Legacy Columns

The legacy columns `price_cents` and `discount_price_cents` remain intact. They are NOT renamed, NOT dropped, and NOT converted. No existing monetary data was copied, divided, or multiplied. The patch is purely additive — it adds two new nullable/defaulted columns alongside the existing ones.

## 7. Confirmation That No Existing Prices Were Converted

No `UPDATE` statements were executed. No existing product, order, payment, or customer records were modified. The local `products` table contained 0 rows at the time of the patch, so no data conversion was possible or needed.

## 8. Why This Is Not a Numbered Migration

- Migration 014 (`014_convert_cents_to_toman.sql`) is explicitly excluded from this task. It was NOT executed, NOT modified, and NOT marked as applied.
- This patch is documented outside the `server/migrations/` directory (which contains only numbered `NNN_*.sql` migration files discovered by `MIGRATION_FILE_PATTERN = /^\d+_.*\.sql$/`).
- The file name `LOCAL_ONLY_PRICE_TOMAN_SCHEMA_PATCH.md` does not match the migration file pattern, so `getAvailableMigrations()` will not discover it.
- No `schema_migrations` history entry was inserted for this patch.
- No migration skipping logic was introduced.

## 9. Reconciliation Requirements Before Any Future Production Deployment

Before Migration 014 is executed in Production, the following must be reconciled:

1. The local `price_toman` / `discount_price_toman` columns added by this patch are additive alongside `price_cents` / `discount_price_cents`. Migration 014 renames `_cents` → `_toman` and divides values by 100. If both the local patch and Migration 014 are present in the same schema, there could be duplicate `_toman` columns (Migration 014's idempotency guard checks `NOT EXISTS (price_toman)` before renaming, so it would skip the rename if `price_toman` already exists).
2. Production deployment must not use this local patch as a substitute for Migration 014. Migration 014 handles the full cents→toman conversion across products, customers, orders, order_items, payments, and discount_codes tables. This local patch only adds columns to the products table.
3. The `schema_migrations` table must reflect Migration 014 as pending before Production runs it.

## 10. Explicit Warning

**This patch must NOT be used as a substitute for Migration 014.**

Migration 014 is the canonical Production path for converting all monetary fields from cents to Toman. This patch is a local-only, additive schema correction to unblock local product creation. It does not convert any existing data, does not touch orders/payments/customers, and does not update `schema_migrations`. Do not run Migration 014 locally. Do not mark Migration 014 as applied.
