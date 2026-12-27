# HOOD — PHASE 13: Final Pre-Production Validation & Restoration Plan

**Status: NOT READY FOR PRODUCTION.** All local code is complete and verified
(240 tests, tsc clean, build success), but production requires pending migrations,
a product data restoration, Supabase bucket creation, and Vercel env var
configuration — none of which have been executed.

---

## Verification basis (distinction key)

- **Verified locally** — confirmed against the local working tree, local tests,
  `tsc --noEmit`, `npm run build`, and read-only inspection of the production
  Supabase audit file (`docs/_supabase_audit.json`, generated 2026-12-20,
  read-only catalog queries only).
- **Verified through production read-only access** — the Supabase catalog audit
  (tables, columns, constraints, indexes, applied migrations, row counts) was
  performed via the existing read-only audit script; no credentials are printed.
- **Not verified** — anything requiring live production writes, Vercel dashboard
  access, or a working local PostgreSQL connection (local DB auth currently
  fails).
- **Requires user action** — every production change listed below.

---

## DELIVERABLE A — Complete migration matrix (001–012)

| # | Filename | Purpose | Tables/columns affected | Required by current code? | Local applied? | Production applied? |
|---|----------|---------|-------------------------|---------------------------|----------------|---------------------|
| 001 | `001_initial.sql` | Initial schema: users, sessions, categories, products, product_images, customers, customer_addresses, orders, order_items, payments, payment_receipts, discount_codes, discount_usage, cms_content, store_settings, payment_settings, inquiries, audit_logs; triggers, indexes | 20 tables | Yes (foundation) | Unknown* | **Yes** (2026-12-19) |
| 002 | `002_password_reset_tokens.sql` | password_reset_tokens table | 1 table | Yes (auth) | Unknown* | **Yes** |
| 003 | `003_add_username_to_users.sql` | users.username + super_admin_unique_idx | users | Yes (admin auth) | Unknown* | **Yes** |
| 004 | `004_add_session_version.sql` | users.session_version column | users | Yes (session revocation) | Unknown* | **Yes** |
| 005 | `005_add_customer_role.sql` | users role CHECK broadened to include 'customer' | users role constraint | Yes (public registration) | Unknown* | **No — PENDING** |
| 006 | `006_product_media.sql` | product_media table + `uq_product_media_single_type` partial unique index | product_media | **Yes — required** (findPublished references it) | Unknown* | **No — PENDING (ROOT CAUSE)** |
| 007 | `007_product_live_preview.sql` | products.live_preview_url + CHECK constraint | products | Yes (live preview) | Unknown* | **No — PENDING** |
| 008 | `008_wide_product_price.sql` | price_cents, discount_price_cents → BIGINT | products | **Yes — required** (3,000,000,000 overflows int4) | Unknown* | **No — PENDING** |
| 009 | `009_wide_order_cents.sql` | order subtotal/total/discount → BIGINT | orders | Yes (checkout totals) | Unknown* | **No — PENDING** |
| 010 | `010_wide_order_item_price.sql` | order_items.unit_price_cents → BIGINT | order_items | Yes (checkout line items) | Unknown* | **No — PENDING** |
| 011 | `011_wide_customer_spent_cents.sql` | customers.total_spent_cents → BIGINT | customers | Yes (customer spent) | Unknown* | **No — PENDING** |
| 012 | `012_product_media_checksum.sql` | product_media.checksum TEXT + partial index | product_media | **Yes — required** (ZIP integrity) | No (we created it) | **No — PENDING** |

\* Local applied migrations could not be verified because the local PostgreSQL
connection fails with SASL authentication (no password in `DATABASE_URL`).
See Deliverable C.

**Dependency order (must run in this sequence):**
`001 → 002 → 003 → 004 → 005 → 006 → 007 → 008 → 009 → 010 → 011 → 012`

- `006` must precede `012` (checksum column added to product_media).
- `008` must precede inserting Halden Peaks (`price_cents = 3,000,000,000`
  overflows `int4` max 2,147,483,647).
- **Pending migrations (production):** 005, 006, 007, 008, 009, 010, 011, 012.
- **Missing migration files:** none — all 12 files exist.
- Tracking table: `schema_migrations(version VARCHAR PK, applied_at)`.
- Migration runner uses `pg_advisory_lock(0x484f4f44)` + per-migration
  transaction (verified by tests).

**Root cause of missing production product (verified via read-only audit):**
Production `schema_migrations` shows only 001–004 applied. `product_media`
table does NOT exist (`006` pending), so `productRepository.findPublished`
(which aggregates `product_media` in `PRODUCT_SELECT`) throws 500 → frontend
`productsStatus.error` → empty-state message "فهرست محصولات فروشگاه در حال
حاضر در دسترس نیست." Also `price_cents` is still `INTEGER` (`008` pending),
so `3,000,000,000` cannot be stored. Production has **0 products, 0 categories**.

---

## DELIVERABLE B — Corrected Halden Peaks SQL restoration script

**File:** `server/migrations/restore-halden-peaks.proposed.sql` (created, NOT executed).

Key corrections vs. the earlier flawed draft:
- Removed the duplicate `slug` column (the earlier draft listed `slug` twice).
- Uses `status = 'published'` (NOT `is_published` — that column does not exist;
  the CHECK constraint allows `published`/`draft`/`out_of_stock`).
- `price_cents = 3000000000` (30,000,000 Tomans × 100), requiring migration 008 (BIGINT).
- Idempotent via `ON CONFLICT (sku) DO UPDATE ... WHERE products.sku = 'HOOD-TPL-001'`.
- Slug-conflict guard: aborts if `slug = 'halden-peaks-residences'` is owned by a
  different SKU (refuses to overwrite an unrelated product).
- `category_id` resolved by subquery `(SELECT id FROM categories WHERE active = true ORDER BY display_order LIMIT 1)` → `NULL` if no active category (nullable FK; no invented category ID).
- Single transaction with `ON_ERROR_STOP`.
- Inserts `product_media` row for `template_zip` with verified checksum
  `46c442a7f06469a3ca70036a91fd7f3ea52a40ff2c255699c8d205077c51c5fa`,
  size `23803899`, driver `supabase`, private-bucket storage path.
- Does NOT fabricate `main_image`/`demo_video` object keys (requires real
  Supabase object upload; admin UI upload path handles this).
- Includes verification SELECTs after insert.

**Execution preconditions:** migrations 006, 008, 012 applied; Supabase buckets
created; user authorization. **Do not execute without authorization.**

---

## DELIVERABLE C — Local database recovery instructions

**Problem:** Local `.env` `DATABASE_URL=postgresql://postgres@localhost:5432/hood`
has no password. PostgreSQL on localhost uses SASL/SCRAM authentication and
rejects the password-less connection (`client password must be a string`).
Consequently the local DB state (products, migrations applied) could not be
verified, and the local `GET /api/products` currently returns 0 published
products through the API (server cannot reach its DB).

**Safest recovery (do not weaken global auth):**

1. **Set the postgres password** (one-time, local only):
   ```
   sudo -u postgres psql -c "ALTER USER postgres PASSWORD '<strong-local-password>';"
   ```
   (Requires OS-level postgres access; does not expose the value in this report.)

2. **Update local `.env`** to include the password in `DATABASE_URL`
   (never commit `.env`):
   ```
   DATABASE_URL=postgresql://postgres:<password>@localhost:5432/hood
   ```
   Alternative: configure `PGPASSWORD` env var or a `.pgpass` file instead of
   embedding the password in the URL.

3. **Verify connectivity** (read-only):
   ```
   PGPASSWORD=<password> psql -h localhost -U postgres -d hood -c "SELECT count(*) FROM products;"
   ```

4. **Apply pending local migrations** (005–012) via `npm run db:migrate` once
   connectivity works. Do not edit historical migrations.

5. **Restore Halden Peaks locally** using Deliverable B's SQL (idempotent).
   Do NOT seed ALIMODES products into HOOD. Do NOT create fake media records.

**Why local API returns 0 products:** The server cannot connect to the local DB
(SASL auth failure), so the product query fails/returns empty. This is a local
configuration issue, not a code bug. The production product absence is a
separate issue (migrations not applied, 0 rows).

---

## DELIVERABLE D — Production Vercel & Supabase configuration checklist

### D.1 Supabase Storage (production)
| Item | Required value | Notes |
|------|---------------|-------|
| Public bucket | `hood-public-media` | `public: true`. Holds main_image, gallery_image, demo_video. |
| Private bucket | `hood-private-media` | `public: false`. Holds template_zip, manual_pdf. Never exposed via public URL. |
| storage.buckets / storage.objects | Already exist in production Supabase (verified read-only) | No new project needed. |

**Bucket routing (verified in code):**
- Public: `main_image`, `gallery_image`, `demo_video`
- Private: `template_zip`, `manual_pdf`
- `getPublicUrl()` returns `''` for private types — no public URL for ZIP/PDF.
- Private downloads served via `/api/products/:id/media/:mediaId/download`
  after `canDownloadProductFile()` authorization (super_admin always; customer
  only with paid order within expiry window).
- Admin upload authorization enforced (`adminOnly` middleware + CSRF).
- Service-role key (`SUPABASE_SERVICE_ROLE_KEY`) read server-side only; never
  exposed via `VITE_*` variables or to the browser.

**Do not create/change production buckets during this phase.**

### D.2 Environment variables (names only — never print values)

| Variable | Server/Client | Local | Production | Purpose | Presence verifiable? |
|----------|---------------|-------|------------|---------|----------------------|
| `DATABASE_URL` | Server | Yes | Yes | PostgreSQL connection | Yes (config loads) |
| `SESSION_SECRET` | Server | Yes | Yes | JWT signing / session security | Yes |
| `NODE_ENV` | Server | `development` | `production` | Runtime mode (controls storage validation) | Yes |
| `PORT` | Server | 3001 | assigned by platform | Backend port | Yes |
| `SUPABASE_URL` | Server | optional | **Required** | Supabase project endpoint | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | optional | **Required** | Supabase admin storage access (server-only) | Yes |
| `SUPABASE_STORAGE_BUCKET_PUBLIC` | Server | optional | **Required** | Public media bucket name (default `hood-public-media`) | Yes |
| `SUPABASE_STORAGE_BUCKET_PRIVATE` | Server | optional | **Required** | Private media bucket name (default `hood-private-media`) | Yes |
| `CORS_ORIGIN` / `FRONTEND_URL` | Server | Yes | Yes | CORS allowed origin | Yes |
| `UPLOAD_MAX_SIZE_MB` | Server | optional | optional | Max upload size (default 5 MB) | Yes |
| `MEDIA_ZIP_MAX_SIZE_MB` | Server | optional | optional | ZIP max size (default 50 MB → covers 23.8 MB) | Yes |
| `MEDIA_DOWNLOAD_EXPIRY_DAYS` | Server | optional | optional | Download link expiry | Yes |
| `VITE_API_URL` | Client (`VITE_*`) | `/api` | production API base | Frontend API base | Yes |
| `HOOD_TEST_ADAPTER_ENABLED` | Server | local only | **must not be set** | Test payment adapter (local-only) | Yes |

**Critical:** Missing `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` in production
now causes an explicit safe error via `assertPersistentStorage()` (called
lazily in `putObject`/`getObject`/`deleteObject`/`objectExists`/`getSignedUploadUrl`),
rather than silently falling back to ephemeral local disk. Production will never
silently use local filesystem storage.

### D.3 Vercel checks to perform (dashboard, user action)
- Confirm the Vercel project linked to GitHub repo `alishowaix/hood`.
- Confirm the production branch is `main`.
- Confirm the production deployment commit matches the local `main` HEAD.
- **Domain identity (unverified):** `.vercel/project.json` records project
  `hood` (`prj_eQ74eHmEGMQCMsBSrHHp6gNwzMWs`); local dev/test scripts target
  `https://hood-gilt.vercel.app`; the supplied production screenshot shows
  `https://hoods-henna.vercel.app`. These appear to be **different domains /
  possibly different Vercel projects**. The user must confirm in the Vercel
  dashboard whether `hoods-henna.vercel.app` is an alias of the `hood` project's
  production deployment, or a separate project. Do not change domains.

---

## DELIVERABLE E — Final go/no-go deployment decision

### Local verification (verified)
| Check | Result |
|-------|--------|
| Unit + integration tests | **240 passed** (21 files) |
| `npx tsc --noEmit` | **Clean** (exit 0) |
| `npm run build` | **Success** (exit 0) |
| ZIP source SHA-256 | **Verified** `46c442a7...` (size 23,803,899) |
| ZIP integrity service | Unit tests pass (accept valid, reject invalid/truncated) |
| Public/private bucket routing | Unit tests pass (ZIP/PDF → private; image/video → public) |
| Production storage validation | Unit tests pass (throws if local disk in production) |

### Production readiness (NOT verified — requires user action)

| Item | Status |
|------|--------|
| Production migrations 005–012 applied | **Not done** (blocker: 006 product_media missing, 008 price BIGINT missing) |
| Halden Peaks product row in production DB | **Not done** (0 products) |
| Supabase buckets created | **Not done** |
| Vercel env vars configured | **Not done** |
| Domain/project identity confirmed | **Not done** (hood-gilt vs hoods-henna) |

### Decision

**GO — for local code.** The implementation is complete, all tests pass,
TypeScript compiles, and the production build succeeds. All code changes are
local and reversible.

**NO-GO — for production deployment.** Production cannot serve Halden Peaks
until the user completes the actions in Deliverables C and D:
1. Apply pending migrations 005–012 to production Supabase (006 and 008 are
   the critical ones).
2. Insert Halden Peaks using the idempotent SQL in Deliverable B.
3. Create Supabase buckets `hood-public-media` / `hood-private-media`.
4. Configure Vercel env vars (DATABASE_URL, SESSION_SECRET, SUPABASE_URL,
   SUPABASE_SERVICE_ROLE_KEY, SUPABASE_STORAGE_BUCKET_PUBLIC,
   SUPABASE_STORAGE_BUCKET_PRIVATE, CORS_ORIGIN, FRONTEND_URL, VITE_API_URL).
5. Confirm Vercel project/domain identity (`hood-gilt` vs `hoods-henna`).
6. Deploy via Vercel.

Do not deploy until items 1–6 are complete. Do not modify production data or
run migrations without explicit authorization.
