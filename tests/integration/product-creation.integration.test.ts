import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../server/index';
import { query } from '../../server/utils/db';
import { config } from '../../server/config';

const app = createApp();

const TEST_SKU = 'HOOD-TEST-001';
const TEST_SLUG = 'hood-test-product-001';
const CLEANUP_SLUGS: string[] = [];
const TEST_SKUS = [TEST_SKU, 'HOOD-DUP-001', 'HOOD-DUP-002', 'HOOD-DUP-SKU', 'HOOD-SEO-001'];
const TEST_SLUGS_ALL = [TEST_SLUG, 'halden-seo-empty', 'halden-dup-slug', 'halden-dup-sku-1', 'halden-dup-sku-2'];

let adminToken: string;
let categoryId: string;

async function signAdminToken(): Promise<string> {
  const result = await query(
    'SELECT id, session_version FROM users WHERE username = $1 AND is_active = true',
    ['adminuser123'],
  );
  const user = result.rows[0];
  if (!user) throw new Error('adminuser123 not found');
  return jwt.sign(
    { id: user.id, email: null, role: 'super_admin', sessionVersion: Number(user.session_version) },
    config.sessionSecret,
    { expiresIn: '1h' },
  );
}

function authCookies(token: string) {
  return [`sessionToken=${token}`, 'csrfToken=test-csrf-token'];
}

async function createProduct(body: Record<string, unknown>, token: string = adminToken) {
  return request(app)
    .post('/api/products')
    .set('Cookie', authCookies(token))
    .set('X-CSRF-Token', 'test-csrf-token')
    .send(body);
}

async function cleanupProducts() {
  for (const slug of CLEANUP_SLUGS) {
    await query('DELETE FROM products WHERE slug = $1', [slug]);
  }
}

beforeAll(async () => {
  // Idempotent start: remove any test products left by an interrupted earlier run.
  await query(
    `DELETE FROM products WHERE slug = ANY($1::text[]) OR sku = ANY($2::text[])`,
    [TEST_SLUGS_ALL, TEST_SKUS],
  );
  adminToken = await signAdminToken();
  const cat = await query("SELECT id FROM categories WHERE slug = $1 LIMIT 1", ['personal-template']);
  categoryId = cat.rows[0]?.id;
  if (!categoryId) throw new Error('category personal-template not found');
});

afterAll(async () => {
  await cleanupProducts();
});

describe('POST /api/products — product creation (real database)', () => {
  const baseBody = (overrides: Record<string, unknown> = {}) => ({
    name: 'Halden Peaks Residences',
    model: 'Premium Website Template',
    sku: TEST_SKU,
    category: categoryId,
    shortDescription: 'A premium cinematic website template for luxury alpine residences.',
    fullDescription: '',
    price: 30000000,
    discountPrice: null,
    stock: 1,
    status: 'draft',
    featured: false,
    bestseller: false,
    isNew: true,
    telegramLink: '',
    seoTitle: 'Halden Peaks Residences | Premium Website Template',
    slug: TEST_SLUG,
    metaDescription: 'Experience Halden Peaks Residences, a premium cinematic website template.',
    livePreviewUrl: '',
    ...overrides,
  });

  it('creates a video-only-ready product with a 30,000,000 price (previously int4 overflow)', async () => {
    const res = await createProduct(baseBody());
    expect(res.status).toBe(201);
    CLEANUP_SLUGS.push(TEST_SLUG);
    expect(res.body.data.slug).toBe(TEST_SLUG);
    expect(res.body.data.price).toBe(30000000);
    expect(res.body.data.status).toBe('draft');
    expect(res.body.data.isNew).toBe(true);
    expect(res.body.data.sku).toBe(TEST_SKU);
    expect(res.body.data.category).toBe(categoryId);

    const row = await query(
      'SELECT price_toman, discount_price_toman, status, is_new FROM products WHERE slug = $1',
      [TEST_SLUG],
    );
    expect(Number(row.rows[0].price_toman)).toBe(30000000);
    expect(row.rows[0].discount_price_toman).toBeNull();
  });

  it('rejects a missing name with a field-level error', async () => {
    const res = await createProduct(baseBody({ name: '' }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'name')).toBe(true);
  });

  it('rejects a missing category', async () => {
    const res = await createProduct(baseBody({ category: '' }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'category')).toBe(true);
  });

  it('rejects an unknown category', async () => {
    const res = await createProduct(baseBody({ category: '00000000-0000-0000-0000-000000000000' }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'category')).toBe(true);
  });

  it('rejects an invalid price', async () => {
    const res = await createProduct(baseBody({ price: 'not-a-number' }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'price')).toBe(true);
  });

  it('rejects a negative price', async () => {
    const res = await createProduct(baseBody({ price: -5000 }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'price')).toBe(true);
  });

  it('rejects invalid stock', async () => {
    const res = await createProduct(baseBody({ stock: 'abc' }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'stock')).toBe(true);
  });

  it('rejects a discount price higher than the price', async () => {
    const res = await createProduct(baseBody({ discountPrice: 40000000 }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields.some((f: { field: string }) => f.field === 'discountPrice')).toBe(true);
  });

  it('accepts empty optional SEO fields', async () => {
    const res = await createProduct(baseBody({ sku: 'HOOD-SEO-001', slug: 'halden-seo-empty' }));
    expect(res.status).toBe(201);
    CLEANUP_SLUGS.push('halden-seo-empty');
  });

  it('rejects a duplicate slug', async () => {
    const first = await createProduct(baseBody({ sku: 'HOOD-DUP-001', slug: 'halden-dup-slug' }));
    expect(first.status).toBe(201);
    CLEANUP_SLUGS.push('halden-dup-slug');

    const second = await createProduct(baseBody({ sku: 'HOOD-DUP-002', slug: 'halden-dup-slug' }));
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('DUPLICATE');
    expect(second.body.error.fields.some((f: { field: string }) => f.field === 'slug')).toBe(true);
  });

  it('rejects a duplicate SKU', async () => {
    const first = await createProduct(baseBody({ sku: 'HOOD-DUP-SKU', slug: 'halden-dup-sku-1' }));
    expect(first.status).toBe(201);
    CLEANUP_SLUGS.push('halden-dup-sku-1');

    const second = await createProduct(baseBody({ sku: 'HOOD-DUP-SKU', slug: 'halden-dup-sku-2' }));
    expect(second.status).toBe(409);
    expect(second.body.error.fields.some((f: { field: string }) => f.field === 'sku')).toBe(true);
  });
});


