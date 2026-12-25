-- Migration 011: Widen customers.total_spent_cents to BIGINT (additive, non-destructive)
--
-- customers.total_spent_cents was INTEGER, which overflows for cumulative spending
-- above 21,474,836.47 when stored as value × 100. A customer purchasing a 30,000,000
-- toman product needs total_spent_cents = 3,000,000,000, exceeding int4 max.
--
-- No existing table, column, or constraint is dropped. Existing data is preserved.

ALTER TABLE customers ALTER COLUMN total_spent_cents TYPE BIGINT;
