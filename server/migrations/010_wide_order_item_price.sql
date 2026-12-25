-- Migration 010: Widen order_items.unit_price_cents to BIGINT (additive, non-destructive)
--
-- unit_price_cents was INTEGER, which overflows for prices above 21,474,836.47 when
-- stored as value × 100. A 30,000,000 toman product needs unit_price_cents =
-- 3,000,000,000, exceeding int4 max (2,147,483,647).
--
-- Migration 009 widened orders.total_cents/subtotal_cents/discount_cents. This migration
-- applies the same widening to order_items.unit_price_cents for consistency.
--
-- No existing table, column, or constraint is dropped. Existing data is preserved.

ALTER TABLE order_items ALTER COLUMN unit_price_cents TYPE BIGINT;
