-- ============================================================================
-- HOOD — Halden Peaks Residences: Production Data Restoration Script (PROPOSED)
-- ============================================================================
-- IMPORTANT: This is a PROPOSED script only. DO NOT EXECUTE against production
-- until the user has explicitly authorized it and the pending migrations
-- (005, 006, 007, 008, 009, 010, 011, 012) have been applied to the production
-- Supabase database.
--
-- Preconditions (must be true before running):
--   1. Migration 008 applied → products.price_cents is BIGINT (holds 3,000,000,000).
--   2. Migration 006 applied → product_media table exists.
--   3. Migration 012 applied → product_media.checksum column exists.
--   4. Supabase buckets exist: hood-public-media (public), hood-private-media (private).
--   5. Template ZIP already uploaded to hood-private-media with the verified
--      storage path below, OR will be uploaded via the admin UI afterwards.
--
-- Safety properties:
--   - Idempotent: safe to re-run; uses ON CONFLICT (sku).
--   - Detects SKU conflict (unique index products_sku_key).
--   - Detects slug conflict with an UNRELATED product (slug unique but different sku)
--     and aborts instead of overwriting another product.
--   - Never invents category IDs, UUIDs, or media object keys.
--   - category_id resolved by subquery → NULL if no active category exists (nullable FK).
--   - All modifications inside a single transaction.
-- ============================================================================

\set ON_ERROR_STOP on
BEGIN;

-- ---------------------------------------------------------------------------
-- Step 1: Detect slug conflict with an unrelated product.
-- If another product already owns 'halden-peaks-residences' under a different
-- SKU, abort rather than overwriting an unrelated record.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  conflicting_sku text;
BEGIN
  SELECT p.sku INTO conflicting_sku
  FROM products p
  WHERE p.slug = 'halden-peaks-residences'
    AND p.sku <> 'HOOD-TPL-001'
  LIMIT 1;

  IF conflicting_sku IS NOT NULL THEN
    RAISE EXCEPTION
      'Aborting: slug ''halden-peaks-residences'' is already owned by product with sku % (different product). Refusing to overwrite.',
      conflicting_sku;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Step 2: Insert (or idempotently update) the Halden Peaks product.
-- Required columns with no default: name, model, sku, slug.
-- category_id is nullable FK → resolved via subquery; NULL if no active category.
-- price_cents = 3,000,000,000 (= 30,000,000 Tomans × 100). Requires migration 008 (BIGINT).
-- status = 'published' (NOT is_published; column is status with CHECK published/draft/out_of_stock).
-- ---------------------------------------------------------------------------
WITH ins AS (
  INSERT INTO products (
    category_id,
    name,
    model,
    sku,
    short_description,
    full_description,
    price_cents,
    discount_price_cents,
    stock,
    status,
    featured,
    bestseller,
    is_new,
    sales_count,
    slug,
    seo_title,
    meta_description,
    main_image_url,
    main_image_alt
  )
  VALUES (
    (SELECT id FROM categories WHERE active = true ORDER BY display_order LIMIT 1),  -- NULL if none
    'Halden Peaks Residences',
    'TPL-001',
    'HOOD-TPL-001',
    'A premium cinematic website template for luxury alpine residences.',
    NULL,
    3000000000,          -- 30,000,000 Tomans × 100 (BIGINT; needs migration 008)
    NULL,
    1,
    'published',
    false,
    false,
    false,
    0,
    'halden-peaks-residences',
    'Halden Peaks Residences | Premium Website Template',
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (sku) DO UPDATE
    SET
      name = EXCLUDED.name,
      model = EXCLUDED.model,
      short_description = EXCLUDED.short_description,
      full_description = EXCLUDED.full_description,
      price_cents = EXCLUDED.price_cents,
      discount_price_cents = EXCLUDED.discount_price_cents,
      stock = EXCLUDED.stock,
      status = EXCLUDED.status,
      slug = EXCLUDED.slug,
      seo_title = EXCLUDED.seo_title,
      meta_description = EXCLUDED.meta_description,
      updated_at = CURRENT_TIMESTAMP
  WHERE products.sku = 'HOOD-TPL-001'
  RETURNING id, sku, slug, price_cents, status
)
SELECT 'PRODUCT_UPSERTED' AS step, id, sku, slug, price_cents, status FROM ins;

-- ---------------------------------------------------------------------------
-- Step 3: Insert media records referencing the product's actual id.
-- template_zip: private bucket, verified SHA-256 checksum (source archive
-- halden-peaks-residences-v1.0.0.zip = 23,803,899 bytes).
--   SHA-256: 46c442a7f06469a3ca70036a91fd7f3ea52a40ff2c255699c8d205077c51c5fa
-- storage_path uses a deterministic key pattern; the actual object must be
-- uploaded to hood-private-media before downloads can succeed.
--
-- main_image / demo_video: public bucket. Object keys are NOT fabricated here --
-- they require real objects uploaded to hood-public-media. Placeholders are
-- omitted intentionally to avoid inserting false media metadata.
-- ---------------------------------------------------------------------------
WITH prod AS (
  SELECT id FROM products WHERE sku = 'HOOD-TPL-001'
)
INSERT INTO product_media (
  product_id,
  media_type,
  storage_driver,
  storage_path,
  original_filename,
  mime_type,
  size_bytes,
  checksum,
  display_order,
  alt_text
)
SELECT
  prod.id,
  'template_zip',
  'supabase',
  'products/' || prod.id::text || '/template_zip/halden-peaks-residences-v1.0.0.zip',
  'halden-peaks-residences-v1.0.0.zip',
  'application/zip',
  23803899,
  '46c442a7f06469a3ca70036a91fd7f3ea52a40ff2c255699c8d205077c51c5fa',
  0,
  'Template ZIP archive'
FROM prod
ON CONFLICT (product_id, media_type)
  WHERE media_type = 'template_zip'
DO UPDATE
  SET
    storage_driver = EXCLUDED.storage_driver,
    storage_path = EXCLUDED.storage_path,
    original_filename = EXCLUDED.original_filename,
    mime_type = EXCLUDED.mime_type,
    size_bytes = EXCLUDED.size_bytes,
    checksum = EXCLUDED.checksum,
    updated_at = CURRENT_TIMESTAMP
WHERE product_media.product_id = (SELECT id FROM products WHERE sku = 'HOOD-TPL-001')
  AND product_media.media_type = 'template_zip';

-- ---------------------------------------------------------------------------
-- Step 4: Verify all inserted records.
-- ---------------------------------------------------------------------------
SELECT 'VERIFY_PRODUCT' AS step,
  p.id, p.name, p.sku, p.slug, p.model,
  p.price_cents,
  p.price_cents / 100 AS price_tomans,
  p.discount_price_cents,
  p.stock,
  p.status,
  c.slug AS category_slug
FROM products p
LEFT JOIN categories c ON c.id = p.category_id
WHERE p.sku = 'HOOD-TPL-001';

SELECT 'VERIFY_MEDIA' AS step,
  pm.id, pm.media_type, pm.storage_driver, pm.storage_path,
  pm.original_filename, pm.mime_type, pm.size_bytes, pm.checksum,
  pm.display_order
FROM product_media pm
JOIN products p ON p.id = pm.product_id
WHERE p.sku = 'HOOD-TPL-001'
ORDER BY pm.media_type;

-- ---------------------------------------------------------------------------
-- Step 5: Confirm exactly one primary ZIP per product (unique-index invariant).
-- ---------------------------------------------------------------------------
SELECT 'ZIP_COUNT' AS step, count(*) AS template_zip_count
FROM product_media pm
JOIN products p ON p.id = pm.product_id
WHERE p.sku = 'HOOD-TPL-001'
  AND pm.media_type = 'template_zip';

COMMIT;
