-- Migration 006: Product media metadata (additive, non-destructive)
-- HOOD - Product media management (main image, gallery images, demo video,
-- installation PDF manual, downloadable template ZIP).
--
-- Notes:
-- - No existing table/column is dropped or altered.
-- - Large binary files are never stored in PostgreSQL; only metadata and the
--   object key (storage_path) inside the configured storage driver.
-- - storage_driver records where the object lives ('local' disk or 'supabase').
-- - Single-value media types are enforced unique per product via a partial index.

CREATE TABLE IF NOT EXISTS product_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  media_type VARCHAR(30) NOT NULL CHECK (
    media_type IN ('main_image', 'gallery_image', 'demo_video', 'manual_pdf', 'template_zip')
  ),
  storage_driver VARCHAR(20) NOT NULL DEFAULT 'local' CHECK (storage_driver IN ('local', 'supabase')),
  storage_path TEXT NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(150) NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  display_order INTEGER NOT NULL DEFAULT 0,
  alt_text VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_product_media_product_id ON product_media(product_id);
CREATE INDEX IF NOT EXISTS idx_product_media_product_type ON product_media(product_id, media_type, display_order);

-- Only one main image / demo video / manual / template ZIP per product.
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_media_single_type
  ON product_media(product_id, media_type)
  WHERE media_type IN ('main_image', 'demo_video', 'manual_pdf', 'template_zip');

COMMENT ON TABLE product_media IS 'Product media metadata; binaries live in object storage (Supabase Storage or local media dir).';
