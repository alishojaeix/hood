import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import type { Application } from 'express';
import { query } from '../../server/utils/db.js';
import jwt from 'jsonwebtoken';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

let app: Application;
let SESSION_SECRET: string;

// Isolated test data
const PRODUCT_ID = '55555555-5555-4555-8555-555555555555';
const ZIP_MEDIA_ID = '66666666-6666-4666-8666-666666666666';
const CATEGORY_ID = 'ea0ad1ef-3d73-4794-8721-15ea283572cd';

const ORIGINAL_ZIP_PATH = path.join(
  'C:',
  'Users',
  'lenovo',
  'Desktop',
  'hood',
  'server',
  'media',
  'products',
  '07ea410a-0853-41df-830a-45953cbf9c1d',
  'template_zip',
  'halden-peaks-residences-v1.0.0.zip',
);

const ORIGINAL_SHA256 =
  '46c442a7f06469a3ca70036a91fd7f3ea52a40ff2c255699c8d205077c51c5fa';

const TEST_USER_EMAIL_1 = 'phase6-customer-1@hood.local';
const TEST_USER_EMAIL_2 = 'phase6-customer-2@hood.local';

let token1: string;
let token2: string;
let orderId1: string;
let user1Id: string;
let user2Id: string;

function makeToken(userId: string, email: string, role: string, sessionVersion: number): string {
  return jwt.sign({ id: userId, email, role, sessionVersion }, SESSION_SECRET, { expiresIn: '1h' });
}

async function insertProduct(): Promise<void> {
  await query(
    `INSERT INTO products
       (id, category_id, name, model, sku, slug, short_description, full_description,
        price_toman, discount_price_toman, stock, status, featured, bestseller, is_new,
        sales_count, seo_title, meta_description, telegram_link, main_image_url, main_image_alt)
     VALUES
       ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
     ON CONFLICT (sku) DO NOTHING`,
    [
      PRODUCT_ID,
      CATEGORY_ID,
      'Phase 6 Test Product',
      'Premium Template',
      'HOOD-PHASE6-TEST-001',
      'hood-phase6-test-001',
      'A test product for Phase 6 customer dashboard testing.',
      '',
      30000000,
      null,
      1,
      'published',
      false,
      false,
      true,
      0,
      'Phase 6 Test Product | Premium Template',
      'Test product for customer dashboard.',
      '',
      null,
      null,
    ],
  );
}

async function deleteProduct(): Promise<void> {
  await query("DELETE FROM products WHERE sku = 'HOOD-PHASE6-TEST-001'");
}

async function insertMedia(mediaId: string, storagePath: string): Promise<void> {
  await query(
    `INSERT INTO product_media
       (id, product_id, media_type, storage_driver, storage_path, original_filename,
        mime_type, size_bytes, checksum, display_order, alt_text)
     VALUES
       ($1, $2, 'template_zip', 'local', $3, $4, $5, $6, $7, 0, null)`,
    [mediaId, PRODUCT_ID, storagePath, `phase6-test-${Date.now()}.zip`, 'application/zip', 23803899, ORIGINAL_SHA256],
  );
}

async function deleteMedia(mediaId: string): Promise<void> {
  await query("DELETE FROM product_media WHERE id = $1", [mediaId]);
}

async function insertUser(email: string, role: string): Promise<string> {
  const result = await query(
    `INSERT INTO users (id, email, password_hash, role, is_active, session_version)
     VALUES (gen_random_uuid(), $1, 'dummy_hash_for_test_only', $2, true, 1)
     RETURNING id`,
    [email, role],
  );
  return result.rows[0].id;
}

async function insertCustomer(email: string, name: string, phone: string): Promise<string> {
  const result = await query(
    `INSERT INTO customers (name, phone, email, tier, status, order_count, total_spent_toman, last_order_date, joined_date)
     VALUES ($1, $2, $3, $4, 'active', 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     RETURNING id`,
    [name, phone, email, null],
  );
  return result.rows[0].id;
}

async function deleteTestUsers(): Promise<void> {
  await query("DELETE FROM users WHERE email LIKE 'phase6-customer-%@hood.local'");
}

async function deleteTestCustomers(): Promise<void> {
  await query("DELETE FROM customers WHERE email LIKE 'phase6-customer-%@hood.local'");
}

async function deleteTestOrders(): Promise<void> {
  await query("DELETE FROM orders WHERE customer_name LIKE 'Phase 6 Test Customer%'");
}

async function deleteTestPurchases(): Promise<void> {
  await query("DELETE FROM customer_purchases WHERE order_id IN (SELECT id FROM orders WHERE customer_name LIKE 'Phase 6 Test Customer%')");
}

function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function createOrderAndPay(token: string, appInstance: Application, port: number): Promise<string> {
  const createRes = await request(appInstance)
    .post('/api/orders')
    .set('Cookie', `sessionToken=${token}; csrfToken=test-csrf-token`)
    .set('X-CSRF-Token', 'test-csrf-token')
    .send({
      customerName: 'Phase 6 Test Customer',
      customerPhone: '09123456793',
      customerEmail: TEST_USER_EMAIL_1,
      customerAddress: 'تهران، خیابان تست، پلاک ۱',
      productName: 'Phase 6 Test Product',
      quantity: 1,
      amount: 30000000,
      date: '۱۴۰۵/۰۹/۲۶',
      time: '۱۲:۱۵',
      trackingNumber: 'TRACK-P6-001',
      destinationCard: '1234567890123458',
      receiptFileName: undefined,
      receiptPreviewUrl: undefined,
      paymentMethod: 'کارت به کارت',
      shippingMethod: 'تحویل آنی دیجیتال',
      adminNote: 'Phase 6 test order',
      items: [
        {
          productId: PRODUCT_ID,
          productName: 'Phase 6 Test Product',
          productModel: 'Premium Template',
          productSku: 'HOOD-PHASE6-TEST-001',
          quantity: 1,
          unitPriceToman: 3000000000,
          snapshotData: null,
        },
      ],
    });
  expect(createRes.status).toBe(201);
  const orderId = createRes.body.data.id;

  const payRes = await request(appInstance)
    .post('/api/payments/test/confirm')
    .set('Cookie', `sessionToken=${token}; csrfToken=test-csrf-token`)
    .set('X-CSRF-Token', 'test-csrf-token')
    .send({ orderId });
  expect(payRes.status).toBe(200);

  return orderId;
}

beforeAll(async () => {
  process.env.HOOD_TEST_ADAPTER_ENABLED = 'true';
  vi.resetModules();
  const { createApp: createAppFresh } = await import('../../server/index.js');
  const { config: configFresh } = await import('../../server/config/index.js');
  app = createAppFresh();
  SESSION_SECRET = configFresh.sessionSecret;

  if (configFresh.isProduction) {
    throw new Error('Test cannot run in production environment');
  }

  await deleteTestPurchases();
  await deleteTestOrders();
  await deleteTestUsers();
  await deleteTestCustomers();
  await deleteMedia(ZIP_MEDIA_ID);
  await deleteProduct();

  await query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id UUID`);
  await query(`
    CREATE TABLE IF NOT EXISTS customer_purchases (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT customer_purchases_user_product_unique UNIQUE (user_id, product_id)
    )
  `);

  await insertProduct();

  const testZipDir = path.join(
    'C:',
    'Users',
    'lenovo',
    'Desktop',
    'hood',
    'server',
    'media',
    'products',
    PRODUCT_ID,
    'template_zip',
  );
  if (!fs.existsSync(testZipDir)) {
    fs.mkdirSync(testZipDir, { recursive: true });
  }
  fs.copyFileSync(
    ORIGINAL_ZIP_PATH,
    path.join(testZipDir, `${ZIP_MEDIA_ID}.zip`),
  );

  await insertMedia(
    ZIP_MEDIA_ID,
    `products/${PRODUCT_ID}/template_zip/${ZIP_MEDIA_ID}.zip`,
  );

  user1Id = await insertUser(TEST_USER_EMAIL_1, 'customer');
  user2Id = await insertUser(TEST_USER_EMAIL_2, 'customer');

  await insertCustomer(TEST_USER_EMAIL_1, 'تست مشتری یک', '09123456793');
  await insertCustomer(TEST_USER_EMAIL_2, 'تست مشتری دو', '09123456794');

  token1 = makeToken(user1Id, TEST_USER_EMAIL_1, 'customer', 1);
  token2 = makeToken(user2Id, TEST_USER_EMAIL_2, 'customer', 1);

  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  (globalThis as any).__P6_TEST_PORT__ = port;
  (globalThis as any).__P6_TEST_SERVER__ = server;

  orderId1 = await createOrderAndPay(token1, app, port);

  // Keep server running for download tests; closed in afterAll
});

afterAll(async () => {
  // Close the test server
  try {
    ((globalThis as any).__P6_TEST_SERVER__ as any).close?.();
  } catch {}
  await deleteTestPurchases();
  await deleteTestOrders();
  await deleteMedia(ZIP_MEDIA_ID);
  await deleteProduct();
  await deleteTestUsers();
  await deleteTestCustomers();

  const testZipPath = path.join(
    'C:',
    'Users',
    'lenovo',
    'Desktop',
    'hood',
    'server',
    'media',
    'products',
    PRODUCT_ID,
    'template_zip',
    `${ZIP_MEDIA_ID}.zip`,
  );
  if (fs.existsSync(testZipPath)) {
    fs.rmSync(testZipPath, { force: true });
  }
  const testZipDir = path.join(
    'C:',
    'Users',
    'lenovo',
    'Desktop',
    'hood',
    'server',
    'media',
    'products',
    PRODUCT_ID,
    'template_zip',
  );
  if (fs.existsSync(testZipDir)) {
    fs.rmSync(testZipDir, { recursive: true, force: true });
  }
  const testProductDir = path.join(
    'C:',
    'Users',
    'lenovo',
    'Desktop',
    'hood',
    'server',
    'media',
    'products',
    PRODUCT_ID,
  );
  if (fs.existsSync(testProductDir)) {
    fs.rmSync(testProductDir, { recursive: true, force: true });
  }
});

function getPort(): number {
  return (globalThis as any).__P6_TEST_PORT__ as number;
}

describe('Customer API: /api/customers/me', () => {
  it('authenticated customer gets own profile', async () => {
    const res = await request(app)
      .get('/api/customers/me')
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(TEST_USER_EMAIL_1);
    expect(res.body.data.name).toBe('تست مشتری یک');
  });

  it('anonymous request is rejected with 401', async () => {
    const res = await request(app).get('/api/customers/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('Customer API: /api/orders/me', () => {
  it('customer gets their own orders', async () => {
    const res = await request(app)
      .get('/api/orders/me')
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    const found = res.body.data.find((o: any) => o.id === orderId1);
    expect(found).toBeDefined();
    expect(found.paymentStatus).toBe('paid');
    expect(found.amount).toBe(30000000);
  });

  it('different customer cannot see other customer orders', async () => {
    const res = await request(app)
      .get('/api/orders/me')
      .set('Cookie', `sessionToken=${token2}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0);
  });

  it('anonymous request is rejected with 401', async () => {
    const res = await request(app).get('/api/orders/me');
    expect(res.status).toBe(401);
  });
});

describe('Customer API: /api/products/me/purchased', () => {
  it('customer gets their purchased products', async () => {
    const res = await request(app)
      .get('/api/products/me/purchased')
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    const found = res.body.data.find((p: any) => p.id === PRODUCT_ID);
    expect(found).toBeDefined();
    expect(found.name).toBe('Phase 6 Test Product');
    expect(found.downloadUrl).toContain('/download');
  });

  it('different customer sees no purchased products', async () => {
    const res = await request(app)
      .get('/api/products/me/purchased')
      .set('Cookie', `sessionToken=${token2}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(0);
  });

  it('anonymous request is rejected with 401', async () => {
    const res = await request(app).get('/api/products/me/purchased');
    expect(res.status).toBe(401);
  });
});

describe('Download Security (Phase 6)', () => {
  it('purchaser can download ZIP with integrity', async () => {
    const port = getPort();
    const res = await fetch(`http://127.0.0.1:${port}/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`, {
      headers: { Cookie: `sessionToken=${token1}` },
    });
    expect(res.status).toBe(200);
    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    expect(sha256).toBe(ORIGINAL_SHA256);
  });

  it('non-purchaser cannot download ZIP', async () => {
    const port = getPort();
    const res = await fetch(`http://127.0.0.1:${port}/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`, {
      headers: { Cookie: `sessionToken=${token2}` },
    });
    expect(res.status).toBe(403);
  });

  it('anonymous cannot download ZIP', async () => {
    const port = getPort();
    const res = await fetch(`http://127.0.0.1:${port}/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`);
    expect(res.status).toBe(401);
  });
});


