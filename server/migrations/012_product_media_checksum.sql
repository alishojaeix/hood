-- Migration 012: Add SHA-256 checksum column to product_media (additive, non-destructive)
--
-- Stores the SHA-256 digest (hex) of each uploaded media object so uploads can be
-- integrity-verified against the source file and downloads can be verified byte-for-byte.
-- Existing rows get NULL until their media is re-uploaded; new uploads populate it.
-- No existing table, column, or constraint is dropped. Existing data is preserved.

ALTER TABLE product_media
  ADD COLUMN IF NOT EXISTS checksum TEXT;

CREATE INDEX IF NOT EXISTS idx_product_media_checksum ON product_media(checksum) WHERE checksum IS NOT NULL;

COMMENT ON COLUMN product_media.checksum IS 'SHA-256 hex digest of the stored media object, used for upload/download integrity verification.';
