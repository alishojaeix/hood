import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import * as fsp from 'fs/promises';
import path from 'path';
import * as os from 'os';
import * as zlib from 'zlib';
import { randomUUID } from 'crypto';
import { query } from '../../server/utils/db.js';
import {
  generateManifest,
  ManifestError,
  parseToman,
  canonicalStringify,
  computeContentHash,
  buildManifest,
  validateManifestStructure,
  type ReleaseManifest,
} from '../../server/services/releaseManifest.js';
import { sha256Hex } from '../../server/services/zipIntegrity.js';

const TEST_DIR = path.join(os.tmpdir(), 'hood-manifest-test-' + Date.now());
const SKU = 'HOOD-MFT-001';
const SLUG = 'hood-manifest-test';
const VERSION = '1.0.0';
const PRICE_TOMAN = 30000000;

let createdProductIds: string[] = [];
let createdCategoryIds: string[] = [];
let fixtureCounter = 0;
let originalMediaDir: string | undefined;

function pngBuffer(): Buffer {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(200),
  ]);
}

function pdfBuffer(): Buffer {
  return Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'ascii');
}

function jpegBuffer(): Buffer {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]), Buffer.alloc(100)]);
}

function mp4Buffer(): Buffer {
  return Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom'), Buffer.alloc(200)]);
}

function buildStoredZip(entries: { name: string; content: Buffer }[]): Buffer {
  let central = Buffer.alloc(0);
  let local = Buffer.alloc(0);
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const crc = zlib.crc32(entry.content) >>> 0;
    const csize = entry.content.length;
    const lh = Buffer.alloc(30);
    lh.write('PK\x03\x04', 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(csize, 18);
    lh.writeUInt32LE(csize, 22);
    lh.writeUInt16LE(name.length, 26);
    local = Buffer.concat([local, lh, name, entry.content]);
    offset = local.length;
    const ch = Buffer.alloc(46);
    ch.write('PK\x01\x02', 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(csize, 20);
    ch.writeUInt32LE(csize, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset - csize - 30 - name.length, 42);
    central = Buffer.concat([central, ch, name]);
  }
  const eocd = Buffer.alloc(22);
  eocd.write('PK\x05\x06', 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(local.length, 16);
  return Buffer.concat([local, central, eocd]);
}

async function writeTempFile(relPath: string, content: Buffer): Promise<string> {
  const full = path.join(TEST_DIR, relPath);
  await fsp.mkdir(path.dirname(full), { recursive: true });
  await fsp.writeFile(full, content);
  return relPath;
}

async function insertProduct(overrides: Record<string, unknown> = {}): Promise<string> {
  const id = randomUUID();
  const fields: Record<string, unknown> = {
    id,
    category_id: null,
    name: 'Manifest Test Product',
    model: 'MFT-TEST',
    sku: overrides.sku ?? SKU,
    short_description: 'A synthetic test product for release manifest validation.',
    full_description: null,
    price_cents: overrides.price_cents ?? PRICE_TOMAN,
    discount_price_cents: null,
    stock: 1,
    status: 'draft',
    featured: false,
    bestseller: false,
    is_new: false,
    sales_count: 0,
    telegram_link: null,
    seo_title: null,
    slug: overrides.slug ?? SLUG,
    meta_description: null,
    main_image_url: null,
    main_image_alt: null,
    live_preview_url: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
  const columns = Object.keys(fields);
  const values = Object.values(fields);
  const params = values.map((_, i) => `$${i + 1}`).join(', ');
  await query(
    `INSERT INTO products (${columns.join(', ')}) VALUES (${params})`,
    values,
  );
  createdProductIds.push(id);
  return id;
}

async function insertMediaRow(productId: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const id = randomUUID();
  const fields: Record<string, unknown> = {
    id,
    product_id: productId,
    media_type: 'main_image',
    storage_driver: 'local',
    storage_path: `products/${productId}/main_image/file.png`,
    original_filename: 'file.png',
    mime_type: 'image/png',
    size_bytes: 0,
    checksum: null,
    display_order: 0,
    alt_text: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
  const columns = Object.keys(fields);
  const values = Object.values(fields);
  const params = values.map((_, i) => `$${i + 1}`).join(', ');
  await query(
    `INSERT INTO product_media (${columns.join(', ')}) VALUES (${params})`,
    values,
  );
  return id;
}

async function createFixture(overrides: {
  sku?: string;
  slug?: string;
  price_cents?: number;
  media?: Array<{ mediaType: string; relPath: string; content: Buffer; sizeBytes?: number; mimeType?: string; checksum?: string | null; displayOrder?: number; altText?: string | null }>;
} = {}): Promise<{ productId: string; cleanup: () => Promise<void> }> {
  const seq = ++fixtureCounter;
  const sku = overrides.sku ?? `${SKU}-${seq}`;
  const slug = overrides.slug ?? `${SLUG}-${seq}`;
  const productId = await insertProduct({ sku, slug, price_cents: overrides.price_cents ?? PRICE_TOMAN });

  const media = overrides.media ?? [
    { mediaType: 'main_image', relPath: `products/${productId}/main_image/hero.png`, content: pngBuffer(), mimeType: 'image/png' },
    { mediaType: 'gallery_image', relPath: `products/${productId}/gallery_image/gallery1.png`, content: pngBuffer(), mimeType: 'image/png' },
    { mediaType: 'demo_video', relPath: `products/${productId}/demo_video/demo.mp4`, content: mp4Buffer(), mimeType: 'video/mp4' },
    { mediaType: 'manual_pdf', relPath: `products/${productId}/manual_pdf/guide.pdf`, content: pdfBuffer(), mimeType: 'application/pdf' },
    { mediaType: 'template_zip', relPath: `products/${productId}/template_zip/template.zip`, content: buildStoredZip([{ name: 'template.html', content: Buffer.from('<html></html>') }]), mimeType: 'application/zip' },
  ];

  const rows: Array<{ id: string; mediaType: string }> = [];
  for (let i = 0; i < media.length; i++) {
    const m = media[i];
    await writeTempFile(m.relPath, m.content);
    const size = m.sizeBytes ?? m.content.length;
    const mime = m.mimeType ?? 'image/png';
    const checksum = m.checksum ?? sha256Hex(m.content);
    await insertMediaRow(productId, {
      media_type: m.mediaType as any,
      storage_path: m.relPath,
      original_filename: path.basename(m.relPath),
      mime_type: mime,
      size_bytes: size,
      checksum,
      display_order: m.displayOrder ?? i,
      alt_text: m.altText ?? null,
    });
    rows.push({ id: '', mediaType: m.mediaType });
  }

  const cleanup = async () => {
    for (const m of media) {
      try { await fsp.rm(path.join(TEST_DIR, m.relPath), { force: true }); } catch {}
    }
    try { await fsp.rm(path.join(TEST_DIR, `products/${productId}`), { recursive: true, force: true }); } catch {}
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    await query('DELETE FROM products WHERE id = $1', [productId]);
  };

  return { productId, cleanup };
}

beforeAll(async () => {
  originalMediaDir = process.env.MEDIA_DIR;
  process.env.MEDIA_DIR = TEST_DIR;
  await fsp.mkdir(TEST_DIR, { recursive: true });
});

afterAll(async () => {
  for (const id of createdProductIds) {
    try { await query('DELETE FROM product_media WHERE product_id = $1', [id]); } catch {}
    try { await query('DELETE FROM products WHERE id = $1', [id]); } catch {}
  }
  try {
    await query("DELETE FROM products WHERE sku LIKE 'HOOD-MFT-%' OR sku LIKE 'HOOD-DUP-%' OR sku LIKE 'HOOD-IDEMP-%'");
  } catch {}
  for (const id of createdCategoryIds) {
    try { await query('DELETE FROM categories WHERE id = $1', [id]); } catch {}
  }
  try { await fsp.rm(TEST_DIR, { recursive: true, force: true }); } catch {}
  try { await fsp.rm(path.resolve(process.cwd(), 'releases'), { recursive: true, force: true }); } catch {}
  if (originalMediaDir === undefined) delete process.env.MEDIA_DIR;
  else process.env.MEDIA_DIR = originalMediaDir;
});

describe('parseToman — BIGINT monetary precision', () => {
  it('converts a pg BIGINT string "30000000" to the exact safe integer toman', () => {
    expect(parseToman('30000000')).toBe(30000000);
  });

  it('rejects values exceeding the JavaScript safe integer range (precision loss)', () => {
    expect(parseToman('9007199254740993')).toBeNull();
  });

  it('rejects negative monetary values', () => {
    expect(parseToman('-5')).toBeNull();
    expect(parseToman('-1')).toBeNull();
  });

  it('rejects non-numeric and fractional strings', () => {
    expect(parseToman('abc')).toBeNull();
    expect(parseToman('30000000.50')).toBeNull();
    expect(parseToman('')).toBeNull();
    expect(parseToman(null)).toBeNull();
    expect(parseToman(undefined)).toBeNull();
  });

  it('accepts zero and safe integers', () => {
    expect(parseToman('0')).toBe(0);
    expect(parseToman(30000000)).toBe(30000000);
  });
});

describe('canonicalStringify — deterministic serialization', () => {
  it('produces identical output regardless of input key order', () => {
    const a = { b: 2, a: 1, c: { d: 4, c: 3 } };
    const b = { c: { c: 3, d: 4 }, a: 1, b: 2 };
    expect(canonicalStringify(a)).toBe(canonicalStringify(b));
  });

  it('produces stable output for arrays', () => {
    expect(canonicalStringify([1, 2, 3])).toBe(canonicalStringify([1, 2, 3]));
    expect(canonicalStringify([1, 2])).not.toBe(canonicalStringify([2, 1]));
  });

  it('serializes null, booleans, strings and numbers', () => {
    expect(canonicalStringify(null)).toBe('null');
    expect(canonicalStringify(true)).toBe('true');
    expect(canonicalStringify('hello')).toBe('"hello"');
    expect(canonicalStringify(42)).toBe('42');
  });
});

describe('computeContentHash — stability and self-exclusion', () => {
  const baseManifest = {
    schema_version: 1,
    release: { version: '1.0.0', sku: SKU, slug: SLUG, createdAt: '2026-01-01T00:00:00.000Z', contentHash: null },
    product: { name: 'x', sku: SKU, slug: SLUG, priceToman: 30000000, status: 'draft' },
    media: [],
    storage: { driver: 'local', publicBucket: 'hood-public-media', privateBucket: 'hood-private-media' },
  } as unknown as ReleaseManifest;

  it('is deterministic across repeated calls', () => {
    expect(computeContentHash(baseManifest)).toBe(computeContentHash(baseManifest));
  });

  it('changes when manifest content changes', () => {
    const h1 = computeContentHash(baseManifest);
    const modified = { ...baseManifest, product: { ...baseManifest.product, name: 'y' } };
    expect(computeContentHash(modified)).not.toBe(h1);
  });

  it('does not include its own hash value', () => {
    const withHash = { ...baseManifest, release: { ...baseManifest.release, contentHash: 'abc123' } };
    const withoutHash = { ...baseManifest, release: { ...baseManifest.release, contentHash: null } };
    expect(computeContentHash(withHash)).toBe(computeContentHash(withoutHash));
  });
});

describe('buildManifest — structure', () => {
  it('builds a manifest with schema version, release, product, media and storage', () => {
    const storage = { driver: 'local' as const, publicBucket: 'hood-public-media', privateBucket: 'hood-private-media' };
    const manifest = buildManifest(
      { id: 'p1', name: 'Test', sku: SKU, slug: SLUG, priceToman: '30000000', status: 'draft' },
      [],
      VERSION,
      storage,
    );
    expect(manifest.schema_version).toBe(1);
    expect(manifest.release.version).toBe(VERSION);
    expect(manifest.release.sku).toBe(SKU);
    expect(manifest.release.slug).toBe(SLUG);
    expect(typeof manifest.release.createdAt).toBe('string');
    expect(typeof manifest.release.contentHash).toBe('string');
    expect(manifest.release.contentHash).toHaveLength(64);
    expect(manifest.product.priceToman).toBe(30000000);
    expect(manifest.product.sku).toBe(SKU);
    expect(manifest.product.slug).toBe(SLUG);
    expect(manifest.storage.driver).toBe('local');
    expect(manifest.storage.publicBucket).toBe('hood-public-media');
    expect(manifest.storage.privateBucket).toBe('hood-private-media');
  });

  it('throws when price_cents is invalid', () => {
    const storage = { driver: 'local' as const, publicBucket: 'b', privateBucket: 'b' };
    expect(() =>
      buildManifest({ id: 'p1', name: 'Test', sku: SKU, slug: SLUG, price_cents: 'not-a-number', status: 'draft' }, [], VERSION, storage),
    ).toThrow(ManifestError);
  });
});

describe('validateManifestStructure — field-level validation', () => {
  const storage = { driver: 'local' as const, publicBucket: 'hood-public-media', privateBucket: 'hood-private-media' };

  function manifestWith(overrides: Partial<ReleaseManifest> = {}): ReleaseManifest {
    return {
      schema_version: 1,
      release: { version: '1.0.0', sku: SKU, slug: SLUG, createdAt: '2026-01-01T00:00:00.000Z', contentHash: 'a'.repeat(64) },
      product: { id: 'p1', categoryId: null, name: 'Test', model: 'M', sku: SKU, slug: SLUG, shortDescription: null, fullDescription: null, priceToman: 30000000, discountPriceToman: null, stock: 1, status: 'draft', featured: false, bestseller: false, isNew: false, salesCount: 0, telegramLink: null, seoTitle: null, metaDescription: null, mainImageUrl: null, mainImageAlt: null, livePreviewUrl: null },
      media: [],
      storage,
      ...overrides,
    };
  }

  it('accepts a fully valid manifest', () => {
    expect(validateManifestStructure(manifestWith())).toEqual([]);
  });

  it('reports a missing SKU', () => {
    const errors = validateManifestStructure(manifestWith({ release: { ...manifestWith().release, sku: '' } }));
    expect(errors.some((e) => e.field === 'release.sku' && e.code === 'REQUIRED')).toBe(true);
  });

  it('reports a missing slug', () => {
    const errors = validateManifestStructure(manifestWith({ release: { ...manifestWith().release, slug: '' } }));
    expect(errors.some((e) => e.field === 'release.slug' && e.code === 'REQUIRED')).toBe(true);
  });

  it('reports an invalid price', () => {
    const errors = validateManifestStructure(manifestWith({ product: { ...manifestWith().product, priceToman: 0 } }));
    expect(errors.some((e) => e.field === 'product.priceToman' && e.code === 'INVALID_PRICE')).toBe(true);
  });

  it('rejects a price exceeding the safe integer range', () => {
    const errors = validateManifestStructure(manifestWith({ product: { ...manifestWith().product, priceToman: 9007199254740993 } }));
    expect(errors.some((e) => e.field === 'product.priceToman')).toBe(true);
  });

  it('reports missing product name', () => {
    const errors = validateManifestStructure(manifestWith({ product: { ...manifestWith().product, name: '' } }));
    expect(errors.some((e) => e.field === 'product.name')).toBe(true);
  });

  it('reports duplicate media references', () => {
    const m = manifestWith();
    m.media = [
      { mediaType: 'main_image' as const, storageDriver: 'local', bucket: 'b', storagePath: 'x', originalFilename: 'x', mimeType: 'image/png', sizeBytes: 1, checksum: null, displayOrder: 0, altText: null },
      { mediaType: 'main_image' as const, storageDriver: 'local', bucket: 'b', storagePath: 'y', originalFilename: 'y', mimeType: 'image/png', sizeBytes: 1, checksum: null, displayOrder: 0, altText: null },
    ];
    const errors = validateManifestStructure(m);
    expect(errors.some((e) => e.code === 'DUPLICATE_MEDIA')).toBe(true);
  });

  it('excludes customer and secret data', () => {
    const m = manifestWith();
    const serialized = JSON.stringify(m);
    for (const forbidden of ['password_hash', 'email', 'order_id', 'user_id', 'payment', 'customer_purchases']) {
      expect(serialized).not.toContain(forbidden);
    }
    const errors = validateManifestStructure(m);
    expect(errors.some((e) => e.code === 'FORBIDDEN_DATA')).toBe(false);
  });
});

describe('generateManifest — local product release', () => {
  let cleanupFns: Array<() => Promise<void>> = [];

  beforeEach(async () => {
    cleanupFns = [];
  });

  afterAll(async () => {
    for (const fn of cleanupFns) {
      try { await fn(); } catch {}
    }
  });

  it('exports a valid product and media manifest locally', async () => {
    const { productId, cleanup } = await createFixture({ sku: SKU, slug: SLUG });
    cleanupFns.push(cleanup);

    const manifest = await generateManifest(productId, { version: VERSION, outputDir: TEST_DIR });
    expect(manifest).toBeDefined();
    expect(manifest.schema_version).toBe(1);
    expect(manifest.release.sku).toBe(SKU);
    expect(manifest.release.slug).toBe(SLUG);
    expect(manifest.product.priceToman).toBe(30000000);
    expect(manifest.product.sku).toBe(SKU);
    expect(manifest.product.slug).toBe(SLUG);
    expect(typeof manifest.release.contentHash).toBe('string');
    expect(manifest.release.contentHash).toHaveLength(64);
    expect(manifest.media.length).toBe(5);
    expect(manifest.media[0].storageDriver).toBe('local');
    expect(manifest.media[0].bucket).toBe('hood-public-media');
    const zipItem = manifest.media.find((m) => m.mediaType === 'template_zip');
    expect(zipItem!.bucket).toBe('hood-private-media');
    const file = path.join(TEST_DIR, SLUG, `v${VERSION}`, 'manifest.json');
    expect(await fsp.access(file).then(() => true).catch(() => false)).toBe(true);
    cleanupFns.push(cleanup);
  });

  it('throws PRODUCT_NOT_FOUND for a missing product', async () => {
    await expect(generateManifest('00000000-0000-0000-0000-000000000000', { version: VERSION, outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'PRODUCT_NOT_FOUND' });
  });

  it('preserves the exact BIGINT price value 30000000 toman', async () => {
    const { productId, cleanup } = await createFixture({ price_cents: PRICE_TOMAN });
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/main_image/hero.png`;
    await writeTempFile(relPath, pngBuffer());
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: relPath, original_filename: 'hero.png', mime_type: 'image/png',
      size_bytes: pngBuffer().length, checksum: sha256Hex(pngBuffer()), display_order: 0,
    });
    const manifest = await generateManifest(productId, { version: '2.0.0', outputDir: TEST_DIR });
    expect(manifest.product.priceToman).toBe(30000000);
    const roundTrip = JSON.parse(JSON.stringify(manifest));
    expect(roundTrip.product.priceToman).toBe(30000000);
  });

  it('blocks release when a referenced media file is missing', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    const missingPath = `products/${productId}/main_image/missing.png`;
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: missingPath, original_filename: 'missing.png', mime_type: 'image/png',
      size_bytes: 100, checksum: 'deadbeef', display_order: 0,
    });
    await expect(generateManifest(productId, { version: '3.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('blocks release when file size does not match metadata', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/main_image/hero.png`;
    await writeTempFile(relPath, pngBuffer());
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: relPath, original_filename: 'hero.png', mime_type: 'image/png',
      size_bytes: 999999, checksum: sha256Hex(pngBuffer()), display_order: 0,
    });
    await expect(generateManifest(productId, { version: '4.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('blocks release when checksum does not match file content', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/main_image/hero.png`;
    await writeTempFile(relPath, pngBuffer());
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: relPath, original_filename: 'hero.png', mime_type: 'image/png',
      size_bytes: pngBuffer().length, checksum: '0'.repeat(64), display_order: 0,
    });
    await expect(generateManifest(productId, { version: '5.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('blocks release when MIME type does not match file content', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/main_image/hero.png`;
    await writeTempFile(relPath, pngBuffer());
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: relPath, original_filename: 'hero.png', mime_type: 'video/mp4',
      size_bytes: pngBuffer().length, checksum: sha256Hex(pngBuffer()), display_order: 0,
    });
    await expect(generateManifest(productId, { version: '6.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('blocks release when the template ZIP is invalid', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/template_zip/template.zip`;
    await writeTempFile(relPath, Buffer.from('not a zip'));
    await insertMediaRow(productId, {
      media_type: 'template_zip', storage_path: relPath, original_filename: 'template.zip', mime_type: 'application/zip',
      size_bytes: 11, checksum: sha256Hex(Buffer.from('not a zip')), display_order: 0,
    });
    await expect(generateManifest(productId, { version: '7.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('blocks release when duplicate media references exist', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/gallery_image/gallery1.png`;
    await writeTempFile(relPath, pngBuffer());
    for (const order of [0, 0]) {
      await insertMediaRow(productId, {
        media_type: 'gallery_image', storage_path: relPath, original_filename: 'gallery1.png', mime_type: 'image/png',
        size_bytes: pngBuffer().length, checksum: sha256Hex(pngBuffer()), display_order: order,
      });
    }
    await expect(generateManifest(productId, { version: '8.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('rejects reusing the same version with different content', async () => {
    const { productId, cleanup } = await createFixture({ sku: 'HOOD-RM-DUP-001', slug: 'hood-rm-dup-test' });
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/main_image/hero.png`;
    await writeTempFile(relPath, pngBuffer());
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: relPath, original_filename: 'hero.png', mime_type: 'image/png',
      size_bytes: pngBuffer().length, checksum: sha256Hex(pngBuffer()), display_order: 0,
    });
    await generateManifest(productId, { version: '9.0.0', outputDir: TEST_DIR });

    // Same version, different product name -> different content hash -> must fail.
    await query('UPDATE products SET name = $1 WHERE id = $2', ['Changed Name', productId]);
    await expect(generateManifest(productId, { version: '9.0.0', outputDir: TEST_DIR })).rejects.toMatchObject({ code: 'DUPLICATE_VERSION' });
  });

  it('allows idempotent retry of the exact same version and content', async () => {
    const { productId, cleanup } = await createFixture({ sku: 'HOOD-IDEMP-001', slug: 'hood-idemp-test' });
    cleanupFns.push(cleanup);
    await query('DELETE FROM product_media WHERE product_id = $1', [productId]);
    const relPath = `products/${productId}/main_image/hero.png`;
    await writeTempFile(relPath, pngBuffer());
    await insertMediaRow(productId, {
      media_type: 'main_image', storage_path: relPath, original_filename: 'hero.png', mime_type: 'image/png',
      size_bytes: pngBuffer().length, checksum: sha256Hex(pngBuffer()), display_order: 0,
    });
    const first = await generateManifest(productId, { version: '10.0.0', outputDir: TEST_DIR });
    const second = await generateManifest(productId, { version: '10.0.0', outputDir: TEST_DIR });
    expect(second.release.contentHash).toBe(first.release.contentHash);
  });

  it('includes media metadata with bucket, size, mime, checksum, display order and alt text', async () => {
    const { productId, cleanup } = await createFixture();
    cleanupFns.push(cleanup);
    const manifest = await generateManifest(productId, { version: '11.0.0', outputDir: TEST_DIR });
    for (const item of manifest.media) {
      expect(item.storageDriver).toBe('local');
      expect(item.bucket).toBeDefined();
      expect(item.storagePath).toBeDefined();
      expect(item.originalFilename).toBeDefined();
      expect(item.mimeType).toBeDefined();
      expect(Number.isInteger(item.sizeBytes) && item.sizeBytes >= 0).toBe(true);
      expect(typeof item.displayOrder).toBe('number');
    }
    const zipItem = manifest.media.find((m) => m.mediaType === 'template_zip');
    expect(zipItem).toBeDefined();
    expect(zipItem!.bucket).toBe('hood-private-media');
    const imageItem = manifest.media.find((m) => m.mediaType === 'main_image');
    expect(imageItem!).toBeDefined();
    expect(imageItem!.bucket).toBe('hood-public-media');
  });
});



