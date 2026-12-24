-- Migration 007: Safe external live preview URL for products (additive)
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS live_preview_url TEXT;

ALTER TABLE products
  DROP CONSTRAINT IF EXISTS products_live_preview_url_safe;

ALTER TABLE products
  ADD CONSTRAINT products_live_preview_url_safe
  CHECK (
    live_preview_url IS NULL
    OR live_preview_url = ''
    OR (
      live_preview_url ~ '^https?://'
      AND live_preview_url !~ '[[:space:][:cntrl:]]'
      AND char_length(live_preview_url) <= 2048
    )
  );

COMMENT ON COLUMN products.live_preview_url IS 'Optional HTTP/HTTPS URL for an external live template preview. Never stores javascript:, data:, or private storage paths.';
