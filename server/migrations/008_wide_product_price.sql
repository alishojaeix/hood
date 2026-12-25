-- Migration 008: Widen product price columns to BIGINT (additive, non-destructive)
--
-- price_cents and discount_price_cents were INTEGER, which overflows for prices
-- above 21,474,836.47 when stored as value × 100. A premium template priced at
-- 30,000,000 tomans needs price_cents = 3,000,000,000, which exceeds int4 max
-- (2,147,483,647) and caused "integer out of range" on product creation.
--
-- No existing table, column, or constraint is dropped. Existing data is preserved.
-- Reverting to INTEGER is only safe while all stored values fit in int4.

ALTER TABLE products ALTER COLUMN price_cents TYPE BIGINT;
ALTER TABLE products ALTER COLUMN discount_price_cents TYPE BIGINT;
