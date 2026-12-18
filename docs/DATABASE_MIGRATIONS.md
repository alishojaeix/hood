# DATABASE MIGRATIONS — ALIMODES / HOOD

**Project:** ALIMODES  
**Migration file:** `server/migrations/001_initial.sql`  
**Date:** 2026-12-17

---

## 1. OVERVIEW

The database schema is defined in a single initial migration. Future schema changes must be added as new migration files, never by modifying applied migrations in place.

---

## 2. MIGRATION FILES

| File | Description | Tables | Status |
|------|-------------|--------|--------|
| `server/migrations/001_initial.sql` | Initial schema (20 tables) | 20 | Created, not yet executed |

---

## 3. TABLES IN MIGRATION 001

| Table | Primary Key | Description |
|-------|-------------|-------------|
| `users` | UUID | Admin accounts with roles |
| `sessions` | UUID | Session tokens with expiration |
| `categories` | UUID | Product categories |
| `products` | UUID | Product catalog |
| `product_images` | UUID | Product image references |
| `customers` | UUID | Customer records |
| `customer_addresses` | UUID | Customer addresses |
| `orders` | UUID | Order headers |
| `order_items` | UUID | Order line items with price snapshots |
| `payments` | UUID | Payment records |
| `payment_receipts` | UUID | Receipt file metadata |
| `discount_codes` | UUID | Discount codes |
| `discount_usage` | UUID | Discount redemption tracking |
| `cms_content` | UUID | CMS content key-value store |
| `store_settings` | UUID | Store settings key-value store |
| `payment_settings` | UUID | Card-to-card payment configuration |
| `inquiries` | UUID | Contact form submissions |
| `audit_logs` | UUID | Administrative action log |

---

## 4. CONSTRAINTS AND INDEXES

### Primary Keys
All tables use `UUID` primary keys with `gen_random_uuid()` default.

### Foreign Keys
- `product_images.product_id` → `products.id` (ON DELETE CASCADE)
- `orders.customer_id` → `customers.id` (ON DELETE SET NULL)
- `order_items.order_id` → `orders.id` (ON DELETE CASCADE)
- `order_items.product_id` → `products.id` (ON DELETE SET NULL)
- `payments.order_id` → `orders.id` (ON DELETE CASCADE)
- `payment_receipts.order_id` → `orders.id` (ON DELETE CASCADE)
- `payment_receipts.verified_by_admin_id` → `users.id` (ON DELETE SET NULL)
- `discount_usage.discount_code_id` → `discount_codes.id` (ON DELETE CASCADE)
- `discount_usage.order_id` → `orders.id` (ON DELETE CASCADE)
- `audit_logs.actor_id` → `users.id` (ON DELETE SET NULL)
- `products.category_id` → `categories.id` (ON DELETE SET NULL)

### Unique Constraints
- `users.email`
- `categories.slug`
- `products.sku`, `products.slug`
- `orders.order_number`, `orders.idempotency_key`
- `discount_codes.code`
- `cms_content(section, key)`
- `store_settings.key`

### Check Constraints
- Monetary values (`price_cents`, `discount_price_cents`, `subtotal_cents`, `discount_cents`, `total_cents`, `unit_price_cents`, `amount_cents`, `value_cents`, `max_discount_cents`, `min_purchase_cents`) ≥ 0
- `discount_price_cents` ≤ `price_cents`
- `stock` ≥ 0
- `sales_count` ≥ 0
- `quantity` ≥ 1
- `usage_limit` > 0
- Role check: `super_admin`, `administrator`, `editor`, `support`
- Order status: `reviewing`, `completed`, `suspended`, `cancelled`
- Payment status: `pending`, `pending_receipt`, `paid`
- Shipping status: `waiting_approval`, `delivered`, `queued`, `not_sent`
- Customer status: `active`, `needs_approval`, `blocked`
- Discount type: `percentage`, `fixed`
- Discount status: `active`, `expired`, `inactive`

### Indexes
- `idx_users_email`, `idx_users_role`
- `idx_sessions_user_id`, `idx_sessions_token_hash`, `idx_sessions_expires_at`
- `idx_categories_slug`, `idx_categories_active`
- `idx_products_category_id`, `idx_products_slug`, `idx_products_status`
- `idx_products_featured`, `idx_products_bestseller`, `idx_products_is_new`, `idx_products_sku`
- `idx_product_images_product_id`
- `idx_customers_email`, `idx_customers_phone`, `idx_customers_status`
- `idx_customer_addresses_customer_id`
- `idx_orders_order_number`, `idx_orders_customer_id`, `idx_orders_payment_status`
- `idx_orders_order_status`, `idx_orders_created_at`, `idx_orders_idempotency_key`
- `idx_order_items_order_id`, `idx_order_items_product_id`
- `idx_payments_order_id`, `idx_payments_provider_reference`, `idx_payments_status`
- `idx_payment_receipts_order_id`
- `idx_discount_codes_code`, `idx_discount_codes_status`
- `idx_discount_usage_discount_code_id`, `idx_discount_usage_order_id`
- `idx_cms_content_section_key`
- `idx_store_settings_key`
- `idx_inquiries_created_at`
- `idx_audit_logs_actor_id`, `idx_audit_logs_entity`, `idx_audit_logs_created_at`

---

## 5. TRIGGERS

Function `update_updated_at_column()` sets `NEW.updated_at = CURRENT_TIMESTAMP` before update.

Triggers on: `users`, `categories`, `products`, `customers`, `orders`, `discount_codes`, `cms_content`, `store_settings`, `payment_settings`.

---

## 6. MONETARY VALUES

All monetary values are stored as **integer cents** to avoid floating-point errors:
- `price_cents`, `discount_price_cents` — product pricing
- `subtotal_cents`, `discount_cents`, `total_cents` — order totals
- `unit_price_cents` — order item snapshot
- `amount_cents` — payment amount
- `value_cents`, `max_discount_cents`, `min_purchase_cents` — discount values
- `total_spent_cents` — customer lifetime value

---

## 7. MIGRATION RUNNER (TO BE IMPLEMENTED)

The current `db:migrate` script executes the SQL directly via `pool.query()`. A proper migration runner should include:

1. **Migration history table** — `schema_migrations(version, applied_at)`
2. **Duplicate execution protection** — check if migration already applied
3. **Transaction-safe execution** — wrap in BEGIN/COMMIT
4. **Migration status command** — list applied vs pending migrations
5. **Clear migration logs** — without secrets
6. **Failure handling** — rollback on error

This is tracked as risk R10 in `docs/REMAINING_RISKS.md`.

---

## 8. MIGRATION RULES

1. **Never modify an applied migration in place.** Create new migration files for changes.
2. **Never automatically rerun an already-applied migration.**
3. **Never drop existing tables or databases.**
4. **Always verify database identity before running migrations.**
5. **Always verify whether the database contains existing data.**
6. **Always have a backup before running migrations on production.**
7. **Always request explicit user approval before running migrations.**

---

## 9. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| Migration not executed | User approval required before running |
| No migration history table | Implement migration runner |
| No migration status command | Add `db:migrate:status` script |
| No backup before migration | User must arrange backup |

---

## 10. EXECUTION CHECKLIST

- [ ] PostgreSQL instance provisioned
- [ ] `DATABASE_URL` configured in `.env`
- [ ] `SESSION_SECRET` configured in `.env`
- [ ] Database identity confirmed (provider, name, environment)
- [ ] Existing data check completed
- [ ] Backup arranged (if existing data)
- [ ] User approval obtained
- [ ] `npm run db:migrate` executed
- [ ] Migration applied successfully verified
- [ ] Backend can connect to database
