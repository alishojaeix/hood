import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import type { Application } from 'express';
import { query } from '../../server/utils/db.js';
import jwt from 'jsonwebtoken';
import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { validateZipBuffer } from '../../server/services/zipIntegrity.js';

let app: Application;
let SESSION_SECRET: string;

// Unique test product for this test file (isolated test-only data)
const PRODUCT_ID = '33333333-3333-4333-8333-333333333333';
const ZIP_MEDIA_ID = '44444444-4444-4444-8444-444444444444';
const CATEGORY_ID = 'ea0ad1ef-3d73-4794-8721-15ea283572cd';

// Path to the original Halden Peaks ZIP on disk (read-only reference)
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

const TEST_USER_EMAIL_1 = 'security-test-customer-1@hood.local';
const TEST_USER_EMAIL_2 = 'security-test-customer-2@hood.local';

let token1: string;
let token2: string;

let originalZipSha256: string;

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
      'Security Test Product',
      'Premium Website Template',
      'HOOD-SECURITY-TEST-001',
      'hood-security-test-001',
      'A premium template used only for security testing.',
      '',
      30000000,
      null,
      1,
      'published',
      false,
      false,
      true,
      0,
      'Security Test Product | Premium Website Template',
      'Experience the security test product.',
      '',
      null,
      null,
    ],
  );
}

async function deleteProduct(): Promise<void> {
  await query("DELETE FROM products WHERE sku = 'HOOD-SECURITY-TEST-001'");
}

async function insertMedia(mediaId: string, storagePath: string, mimeType: string, sizeBytes: number, checksum: string | null): Promise<void> {
  await query(
    `INSERT INTO product_media
       (id, product_id, media_type, storage_driver, storage_path, original_filename,
        mime_type, size_bytes, checksum, display_order, alt_text)
     VALUES
       ($1, $2, 'template_zip', 'local', $3, $4, $5, $6, $7, 0, null)`,
    [mediaId, PRODUCT_ID, storagePath, `security-test-${Date.now()}.zip`, mimeType, sizeBytes, checksum],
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

async function deleteTestUsers(): Promise<void> {
  await query("DELETE FROM users WHERE email LIKE 'security-test-customer-%@hood.local'");
}

async function deleteTestCustomers(): Promise<void> {
  await query("DELETE FROM customers WHERE phone IN ('09123456791', '09123456792')");
}

async function deleteTestOrders(): Promise<void> {
  await query("DELETE FROM orders WHERE customer_name LIKE 'Security Test Customer%'");
}

async function deleteTestPurchases(): Promise<void> {
  await query("DELETE FROM customer_purchases WHERE order_id IN (SELECT id FROM orders WHERE customer_name LIKE 'Security Test Customer%')");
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
      customerName: 'Security Test Customer',
      customerPhone: '09123456791',
      customerEmail: TEST_USER_EMAIL_1,
      customerAddress: 'تهران، خیابان تست، پلاک ۱',
      productName: 'Security Test Product',
      quantity: 1,
      amount: 30000000,
      date: '۱۴۰۵/۰۹/۲۶',
      time: '۱۲:۱۵',
      trackingNumber: 'TRACK-SEC-001',
      destinationCard: '1234567890123456',
      receiptFileName: undefined,
      receiptPreviewUrl: undefined,
      paymentMethod: 'کارت به کارت',
      shippingMethod: 'تحویل آنی دیجیتال',
      adminNote: 'Security test order',
      items: [
        {
          productId: PRODUCT_ID,
          productName: 'Security Test Product',
          productModel: 'Premium Website Template',
          productSku: 'HOOD-SECURITY-TEST-001',
          quantity: 1,
          unitPriceCents: 3000000000,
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

async function downloadZip(port: number, cookie: string): Promise<{ status: number; headers: Record<string, string>; buffer: Buffer }> {
  const res = await fetch(`http://127.0.0.1:${port}/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`, {
    headers: { Cookie: cookie },
  });
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => { headers[key] = value; });
  const arrayBuffer = await res.arrayBuffer();
  return { status: res.status, headers, buffer: Buffer.from(arrayBuffer) };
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

  // Clean up leftover test data
  await deleteTestPurchases();
  await deleteTestOrders();
  await deleteTestUsers();
  await deleteTestCustomers();
  await deleteMedia(ZIP_MEDIA_ID);
  await deleteProduct();

  // Ensure schema for customer_purchases exists (test-only setup, migration 013 not executed)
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

  originalZipSha256 = await computeFileSha256(ORIGINAL_ZIP_PATH);

  await insertProduct();

  // Copy the original ZIP to the test product's media directory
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
    'application/zip',
    23803899,
    ORIGINAL_SHA256,
  );

  const user1Id = await insertUser(TEST_USER_EMAIL_1, 'customer');
  const user2Id = await insertUser(TEST_USER_EMAIL_2, 'customer');

  token1 = makeToken(user1Id, TEST_USER_EMAIL_1, 'customer', 1);
  token2 = makeToken(user2Id, TEST_USER_EMAIL_2, 'customer', 1);

  // Start server on random port for fetch-based binary downloads
  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  (globalThis as any).__TEST_PORT__ = port;

  // User1 purchases the product (supertest works on the app directly)
  await createOrderAndPay(token1, app, port);

  // Keep server running for the duration of the tests; closed in afterAll
});

afterAll(async () => {
  // Clean up test-created records only
  await deleteTestPurchases();
  await deleteTestOrders();
  await deleteMedia(ZIP_MEDIA_ID);
  await deleteProduct();
  await deleteTestUsers();
  await deleteTestCustomers();

  // Remove test ZIP file from disk (test-only media)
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
  return (globalThis as any).__TEST_PORT__ as number;
}

describe('Download Security: Authentication', () => {
  it('anonymous ZIP request is rejected with 401', async () => {
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('invalid customer session is rejected with 401', async () => {
    const badToken = jwt.sign(
      { id: '00000000-0000-0000-0000-000000000000', email: 'nonexistent@hood.local', role: 'customer', sessionVersion: 1 },
      SESSION_SECRET,
      { expiresIn: '1h' },
    );
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${badToken}`);
    expect(res.status).toBe(401);
  });

  it('customer accessing admin media routes is rejected with 403', async () => {
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(403);
  });

  it('customer accessing admin media delete is rejected with 403', async () => {
    const res = await request(app)
      .delete(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(403);
  });
});

describe('Download Security: Authorization', () => {
  it('non-purchaser download is rejected with 403', async () => {
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token2}`);
    expect(res.status).toBe(403);
  });

  it('different customer cannot download purchaser ZIP', async () => {
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token2}`);
    expect(res.status).toBe(403);
  });

  it('product ID manipulation is rejected with 404', async () => {
    const fakeProductId = '11111111-1111-4111-8111-111111111112';
    const res = await request(app)
      .get(`/api/products/${fakeProductId}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(404);
  });

  it('media ID manipulation is rejected with 404', async () => {
    const fakeMediaId = '44444444-4444-4444-8444-444444444445';
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${fakeMediaId}/download`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(404);
  });

  it('non-UUID media ID is rejected with 400', async () => {
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/not-a-uuid/download`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(400);
  });
});

describe('Download Security: Payment Entitlement', () => {
  it('pending payment does not grant download access', async () => {
    // Create an order but don't pay - download should be denied
    const createRes = await request(app)
      .post('/api/orders')
      .set('Cookie', `sessionToken=${token2}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        customerName: 'Security Test Customer 2',
        customerPhone: '09123456792',
        customerEmail: TEST_USER_EMAIL_2,
        customerAddress: 'تهران، خیابان تست، پلاک ۲',
        productName: 'Security Test Product',
        quantity: 1,
        amount: 30000000,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۱۵',
        trackingNumber: 'TRACK-SEC-002',
        destinationCard: '1234567890123457',
        receiptFileName: undefined,
        receiptPreviewUrl: undefined,
        paymentMethod: 'کارت به کارت',
        shippingMethod: 'تحویل آنی دیجیتال',
        adminNote: 'Security test order 2 (unpaid)',
        items: [
          {
            productId: PRODUCT_ID,
            productName: 'Security Test Product',
            productModel: 'Premium Website Template',
            productSku: 'HOOD-SECURITY-TEST-001',
            quantity: 1,
            unitPriceCents: 3000000000,
            snapshotData: null,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.paymentStatus).toBe('pending');

    const downloadRes = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token2}`);
    expect(downloadRes.status).toBe(403);
  });

  it('successful payment grants download access with correct ZIP integrity', async () => {
    const port = getPort();
    const result = await downloadZip(port, `sessionToken=${token1}`);
    expect(result.status).toBe(200);
    expect(result.headers['content-type']).toBe('application/zip');
    expect(result.headers['content-disposition']).toContain('attachment');
    expect(result.headers['cache-control']).toContain('private');
    expect(result.headers['cache-control']).toContain('no-store');

    const downloadedSha256 = createHash('sha256').update(result.buffer).digest('hex');
    expect(downloadedSha256).toBe(ORIGINAL_SHA256);
    expect(downloadedSha256).toBe(originalZipSha256);
  });
});

describe('Download Security: Filesystem', () => {
  it('public URL access to private ZIP is rejected with 403', async () => {
    // /api/media/<storagePath> route should reject ZIP mime types
    const storagePath = `products/${PRODUCT_ID}/template_zip/${ZIP_MEDIA_ID}.zip`;
    const res = await request(app).get(`/api/media/${encodeURIComponent(storagePath)}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('path traversal in media path is rejected with 400', async () => {
    const res = await request(app).get('/api/media/../../../etc/passwd');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PATH');
  });

  it('missing ZIP download returns 404 without leaking path info', async () => {
    const missingMediaId = '22222222-2222-4222-8222-222222222224';
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${missingMediaId}/download`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('MEDIA_NOT_FOUND');
    // Error message should not contain absolute file paths
    expect(JSON.stringify(res.body)).not.toContain('/server/media/');
    expect(JSON.stringify(res.body)).not.toContain('C:\\');
  });

  it('invalid media record (wrong product) returns 404', async () => {
    const res = await request(app)
      .get(`/api/products/11111111-1111-4111-8111-111111111112/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(404);
  });
});

describe('Download Security: Download Behavior', () => {
  it('valid authorized download returns correct ZIP with integrity', async () => {
    const port = getPort();
    const result = await downloadZip(port, `sessionToken=${token1}`);
    expect(result.status).toBe(200);
    expect(result.buffer.length).toBeGreaterThan(0);

    const downloadedSha256 = createHash('sha256').update(result.buffer).digest('hex');
    expect(downloadedSha256).toBe(ORIGINAL_SHA256);

    // Verify the downloaded bytes are a valid ZIP
    const zipResult = validateZipBuffer(result.buffer);
    expect(zipResult.ok).toBe(true);
    expect(zipResult.size).toBe(result.buffer.length);
  });

  it('repeated authorized download returns identical bytes', async () => {
    const port = getPort();
    const res1 = await downloadZip(port, `sessionToken=${token1}`);
    const res2 = await downloadZip(port, `sessionToken=${token1}`);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const sha1 = createHash('sha256').update(res1.buffer).digest('hex');
    const sha2 = createHash('sha256').update(res2.buffer).digest('hex');
    expect(sha1).toBe(sha2);
    expect(sha1).toBe(ORIGINAL_SHA256);
  });

  it('Content-Disposition header is safe (no header injection)', async () => {
    const res = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token1}`);
    expect(res.status).toBe(200);
    const disposition = res.headers['content-disposition'] as string;
    expect(disposition).toContain('attachment');
    // No newline injection
    expect(disposition).not.toMatch(/\r?\n/);
    expect(disposition).not.toMatch(/\r/);
  });
});
