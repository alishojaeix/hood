# HOOD — PHASE 24 Production Migration Plan (Toman Refactor)

**Owner authorization required before any production execution.** Do not run migrations or connect to production for writes without explicit approval.

---

## 1. Preconditions

- Verified pre-change backup exists:
  - File: `hood-production-20261227-101856.dump`
  - Path: `C:\Users\lenovo\Desktop\HOOD-PRODUCTION-BACKUPS\`
  - SHA-256: `2547F83E08EE1F82CD7B37C3EB8058436A2EF427ED47BDB161EC8ED9D43429FA`
  - Do NOT modify or overwrite this backup.
- Fresh production backup taken immediately before migration (supersedes/restores from the above if needed).
- Migration 001–013 already applied to production? Verify via `schema_migrations` table before running 014. Migration 014 is additive/renaming and depends on the `_cents` columns existing (they do, from 001–011).
- `payments.amount_cents` is currently `INTEGER` on production (never widened by 008–011). Migration 014 widens it to `BIGINT` as `amount_toman`.
- No client-side price manipulation possible: backend resolves authoritative product price from DB (`orderController` line ~431).

---

## 2. Exact migrations to execute

Run exactly ONE migration file, in sequence, via the existing advisory-lock runner:

```
server/migrations/014_convert_cents_to_toman.sql
```

The runner uses `pg_advisory_lock(0x484f4f44)` + per-migration transaction + `schema_migrations` tracking. Migration 014 is transactional and idempotent-guarded (skips columns already renamed).

Migration 014 does, inside one transaction:
1. For each legacy `_cents` column (only if the `_toman` column does not already exist):
   - Assert every stored value is divisible by 100; if any value is not, `RAISE EXCEPTION` → whole transaction rolls back.
   - `RENAME COLUMN <col>_cents TO <col>_toman`.
   - `ALTER COLUMN <col>_toman TYPE BIGINT`.
   - `UPDATE ... SET <col>_toman = <col>_toman / 100`.
2. Columns converted (legacy `_cents` → `_toman`, all BIGINT):
   - `products.price_cents` → `price_toman`
   - `products.discount_price_cents` → `discount_price_toman`
   - `customers.total_spent_cents` → `total_spent_toman`
   - `orders.subtotal_cents` → `subtotal_toman`
   - `orders.discount_cents` → `discount_toman`
   - `orders.total_cents` → `total_toman`
   - `order_items.unit_price_cents` → `unit_price_toman`
   - `payments.amount_cents` → `amount_toman` (INTEGER → BIGINT; overflow risk eliminated)
   - `discount_codes.value_cents` → `value_toman`
   - `discount_codes.min_purchase_cents` → `min_purchase_toman`
   - `discount_codes.max_discount_cents` → `max_discount_toman`
3. Column comments document the canonical Toman unit.
4. All foreign keys, indexes, constraints, defaults, and data preserved (RENAME COLUMN keeps them; PostgreSQL auto-rewrites CHECK constraint expressions).

Conversion rule (verified from audit): every legacy `_cents` field held Iranian Toman × 100. So `cents / 100 = toman`. No field is blindly divided; each is divisibility-checked first.

---

## 3. Exact data conversions

| Table.column (legacy) | New column | Unit conversion | Production Halden Peaks value |
|---|---|---|---|
| products.price_cents | price_toman (BIGINT) | / 100 | 3,000,000,000 → 30,000,000 toman |
| products.discount_price_cents | discount_price_toman (BIGINT) | / 100 | (per record) |
| customers.total_spent_cents | total_spent_toman (BIGINT) | / 100 | (per record) |
| orders.subtotal_cents | subtotal_toman (BIGINT) | / 100 | (per record) |
| orders.discount_cents | discount_toman (BIGINT) | / 100 | (per record) |
| orders.total_cents | total_toman (BIGINT) | / 100 | (per record) |
| order_items.unit_price_cents | unit_price_toman (BIGINT) | / 100 | (per record) |
| payments.amount_cents | amount_toman (BIGINT) | / 100 | (per record; INTEGER→BIGINT) |
| discount_codes.value_cents | value_toman (BIGINT) | / 100 | (per record) |
| discount_codes.min_purchase_cents | min_purchase_toman (BIGINT) | / 100 | (per record) |
| discount_codes.max_discount_cents | max_discount_toman (BIGINT) | / 100 | (per record) |

No multiplication by 100 anywhere. All values verified divisible by 100 before conversion; migration aborts (rolls back) otherwise.

---

## 4. Pre-migration backup requirements

1. Take a fresh `pg_dump` / `pg_basebackup` of the production database immediately before running 014. Store alongside `hood-production-20261227-101856.dump`.
2. Record current `schema_migrations` state (which of 001–013 applied).
3. Confirm `payments.amount_cents` is `INTEGER` and note max value (to confirm BIGINT widening suffices).
4. Do NOT execute `restore-halden-peaks.proposed.sql` (task-explicit prohibition).
5. Do NOT connect to production for writes until authorized.

---

## 5. Expected schema changes

- 11 columns renamed `<name>_cents` → `<name>_toman` and widened to BIGINT.
- `payments.amount_toman` changes type INTEGER → BIGINT.
- Column comments added documenting Toman unit.
- No tables dropped, no foreign keys lost, no indexes lost, no defaults lost.
- Application code now references only `_toman` columns (server refactor complete; verified `tsc --noEmit` clean, `npm run build` success).

---

## 6. Rollback / recovery strategy

- Migration 014 runs in a single transaction with `ON_ERROR_STOP` semantics via `RAISE EXCEPTION` on any non-divisible value → full rollback, schema unchanged, `schema_migrations` not advanced.
- If migration partially applied and failed: restore from the fresh pre-migration backup (pg_restore), then re-run 014 after resolving the offending data.
- Rollback to pre-014 state = restore the pre-migration backup. There is no down-migration SQL for 014 (renames are destructive of the old column names); recovery is via backup restore.
- The `schema_migrations` advisory lock ensures only one migration runs at a time.

---

## 7. Verification SQL (read-only, run after migration)

```sql
-- 1. Confirm migration recorded
SELECT version, applied_at FROM schema_migrations WHERE version = '014';

-- 2. Confirm _toman columns exist and are BIGINT; _cents columns gone
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_name IN ('products','orders','order_items','payments','customers','discount_codes')
  AND column_name LIKE '%toman'
ORDER BY table_name, ordinal_position;

-- 3. Confirm no _cents money columns remain
SELECT table_name, column_name
FROM information_schema.columns
WHERE column_name LIKE '%_cents';

-- 4. Halden Peaks product price (by SKU, not approximate name)
SELECT sku, slug, status, price_toman, discount_price_toman
FROM products WHERE sku = 'HOOD-TPL-001';

-- 5. Confirm price_toman values are all whole toman (no residual cents scale)
SELECT COUNT(*) AS non_whole FROM products WHERE price_toman % 1 <> 0;

-- 6. payments.amount_toman is BIGINT
SELECT column_name, data_type FROM information_schema.columns
WHERE table_name = 'payments' AND column_name = 'amount_toman';

-- 7. Foreign keys & indexes preserved
SELECT conname, conrelid::regclass FROM pg_constraint WHERE conrelid::regclass::text IN ('products','orders','order_items','payments','customers','discount_codes');
SELECT indexname, tablename FROM pg_indexes WHERE schemaname='public';
```

Expected Halden Peaks result: `sku = HOOD-TPL-001`, `slug = halden-peaks-residences`, `price_toman = 30000000`.

---

## 8. Payment compatibility checks

- Canonical unit is Toman. If a payment gateway requires Iranian Rial (IRR), convert **only at the gateway boundary**: `rial = toman × 10` (server/utils/toman.ts `tomanToRial`).
- Halden Peaks: 30,000,000 Toman → 300,000,000 Rial at the gateway boundary.
- Never confuse Rial, Toman, or a cents unit. No `× 100` anywhere.
- `payments.amount_toman` is now BIGINT — no overflow for 30,000,000 toman (or any realistic amount).
- Gateway callbacks must supply amounts in Toman (matching `order.total_toman`) or be converted at the boundary before comparison.

---

## 9. Product verification steps (Halden Peaks)

Identify ONLY by SKU `HOOD-TPL-001` and slug `halden-peaks-residences` (never approximate names). Preserve:
- Product name, SKU, slug, main image, gallery, demo video, live preview URL, template ZIP, documentation, published status, stock, product_media records.
- Do NOT recreate or duplicate the product or its media.

After migration, verify `price_toman = 30000000` for `sku = 'HOOD-TPL-001'`.

---

## 10. Production execution gate

- Requires separate explicit owner authorization.
- Do not deploy, do not push, do not connect to production for writes until authorized.
- Local-only verification is complete for code (`tsc --noEmit` clean, `npm run build` success, pure unit tests pass). Database-dependent steps (migration application, integration tests against real DB, Halden Peaks data correction) are BLOCKED in this environment because no local PostgreSQL is reachable (SASL auth failure, documented in PHASE13_FINAL_REPORT.md).
