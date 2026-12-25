-- Migration 009: Widen order monetary columns to BIGINT (additive, non-destructive)
--
-- order total_cents, subtotal_cents, and discount_cents were INTEGER, which overflows
-- for prices above 21,474,836.47 when stored as value × 100. A premium template priced
-- at 30,000,000 tomans needs total_cents = 3,000,000,000, which exceeds int4 max
-- (2,147,483,647).
--
-- Migration 008 already widened products.price_cents and products.discount_price_cents.
-- This migration applies the same widening to the orders table so order totals remain
-- consistent with product prices.
--
-- No existing table, column, or constraint is dropped. Existing data is preserved.

ALTER TABLE orders ALTER COLUMN total_cents TYPE BIGINT;
ALTER TABLE orders ALTER COLUMN subtotal_cents TYPE BIGINT;
ALTER TABLE orders ALTER COLUMN discount_cents TYPE BIGINT;
