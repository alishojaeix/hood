-- Migration 013: Add authenticated user relationship to orders and purchase entitlement table
-- HOOD - One successful purchase per authenticated user per product.
--
-- This migration:
-- 1. Adds orders.user_id (UUID, references users(id)) to link orders to authenticated accounts.
-- 2. Creates customer_purchases table to record successful purchases.
-- 3. Enforces UNIQUE(user_id, product_id) on customer_purchases so a user can
--    successfully purchase each product only once.
-- 4. Adds lookup indexes for efficient entitlement checks.
--
-- The customer_purchases table represents successfully completed purchases,
-- not checkout attempts. Pending, failed, or cancelled orders do not insert
-- into this table. Insertion happens atomically with the payment success
-- transition within the same database transaction.
--
-- Idempotent: uses IF NOT EXISTS / IF EXISTS guards consistent with existing
-- migration conventions (see 012_product_media_checksum.sql).

-- Step 1: Add authenticated user reference to orders.
-- Kept nullable so existing/historical orders without a user association remain valid.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS user_id UUID;

-- Add foreign key only if not already present (PostgreSQL does not support
-- ADD CONSTRAINT IF NOT EXISTS, so we guard via a DO block).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_user_id_fkey'
      AND conrelid = 'orders'::regclass
  ) THEN
    ALTER TABLE orders
      ADD CONSTRAINT orders_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);

-- Step 2: Create purchase entitlement table.
CREATE TABLE IF NOT EXISTS customer_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

  -- Central invariant: one successful purchase per authenticated user per product.
  CONSTRAINT customer_purchases_user_product_unique UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_purchases_user_id ON customer_purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_customer_purchases_product_id ON customer_purchases(product_id);
CREATE INDEX IF NOT EXISTS idx_customer_purchases_order_id ON customer_purchases(order_id);

COMMENT ON TABLE customer_purchases IS
  'Record of successful purchases. One row per (user_id, product_id). Enforced by UNIQUE constraint.';

COMMENT ON COLUMN customer_purchases.user_id IS 'Authenticated users.id who completed the purchase.';
COMMENT ON COLUMN customer_purchases.product_id IS 'Product that was purchased.';
COMMENT ON COLUMN customer_purchases.order_id IS 'The order through which the purchase was completed.';
