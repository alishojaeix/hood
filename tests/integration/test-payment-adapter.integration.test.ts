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

// Unique product for this E2E test (won't conflict with other tests)
// UUIDs must be RFC 4122 compliant: version digit [1-5], variant digit [89ab]
const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';
const ZIP_MEDIA_ID = '22222222-2222-4222-8222-222222222222';
const CATEGORY_ID = 'ea0ad1ef-3d73-4794-8721-15ea283572cd';

// Path to the original ZIP on disk (used to compute original SHA-256)
const ORIGINAL_ZIP_PATH = path.join(
  'C:',
  'Users',
  'lenovo',
  'Desktop',
  'hood',
  'server',
  'media',
  'products',
  '0cd685f9-3295-44b9-a171-116b0ff6f434',
  'template_zip',
  '43bbfab6-fb38-48a4-be21-8c412aef405c.zip',
);

const ORIGINAL_SHA256 =
  '46c442a7f06469a3ca70036a91fd7f3ea52a40ff2c255699c8d205077c51c5fa';

const TEST_USER_EMAIL_1 = 'test-customer-e2e-1@hood.local';
const TEST_USER_EMAIL_2 = 'test-customer-e2e-2@hood.local';

let token1: string;
let token2: string;
let orderId1: string;
let orderId2: string;
let originalZipSha256: string;

function makeToken(userId: string, email: string, role: string, sessionVersion: number): string {
  return jwt.sign({ id: userId, email, role, sessionVersion }, SESSION_SECRET, { expiresIn: '1h' });
}

async function insertProduct(): Promise<void> {
  await query(
    `INSERT INTO products
       (id, category_id, name, model, sku, slug, short_description, full_description,
        price_cents, discount_price_cents, stock, status, featured, bestseller, is_new,
        sales_count, seo_title, meta_description, telegram_link, main_image_url, main_image_alt)
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
      ON CONFLICT (sku) DO NOTHING`,
    [
      PRODUCT_ID,
      CATEGORY_ID,
      'مجتمع مسکونی هالدن پیکس (تست)',
      'Premium Website Template',
      'HOOD-E2E-001',
      'halden-peaks-residences-e2e',
      'A premium cinematic website template for luxury alpine residences.',
      '',
      3000000000,
      null,
      1,
      'published',
      false,
      false,
      true,
      0,
      'Halden Peaks Residences | Premium Website Template',
      'Experience Halden Peaks Residences, a premium cinematic website template.',
      '',
      null,
      null,
    ],
  );
}

async function deleteProduct(): Promise<void> {
  await query("DELETE FROM products WHERE sku = 'HOOD-E2E-001'");
}

async function insertMedia(): Promise<void> {
  await query(
    `INSERT INTO product_media
       (id, product_id, media_type, storage_driver, storage_path, original_filename,
        mime_type, size_bytes, display_order, alt_text)
      VALUES
        ($1, $2, 'template_zip', 'local', $3, $4, $5, $6, 0, null)`,
    [
      ZIP_MEDIA_ID,
      PRODUCT_ID,
      `products/${PRODUCT_ID}/template_zip/${ZIP_MEDIA_ID}.zip`,
      'halden-peaks-residences-v1.0.0.zip',
      'application/zip',
      23803899,
    ],
  );
}

async function deleteMedia(): Promise<void> {
  await query("DELETE FROM product_media WHERE id = $1", [ZIP_MEDIA_ID]);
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
  await query("DELETE FROM users WHERE email LIKE 'test-customer-e2e-%@hood.local'");
}

async function deleteTestCustomers(): Promise<void> {
  await query("DELETE FROM customers WHERE phone IN ('09123456789', '09123456790')");
}

async function deleteTestOrders(): Promise<void> {
  await query("DELETE FROM orders WHERE customer_name LIKE 'E2E Test Customer%'");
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

async function downloadZip(port: number, cookie: string): Promise<Buffer> {
  const res = await fetch(`http://127.0.0.1:${port}/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`, {
    headers: { Cookie: cookie },
  });
  if (!res.ok) {
    throw new Error(`Download failed with status ${res.status}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

beforeAll(async () => {
  // Enable the test-only payment adapter for this test run.
  // This flag is required by the controller as defense-in-depth and must
  // be explicitly set to 'true' — it is never enabled in production.
  process.env.HOOD_TEST_ADAPTER_ENABLED = 'true';

  // config.isLocalTestEnvironment is computed at module load time. The flag
  // must be set before importing the app so the mount guard sees it.
  vi.resetModules();
  const { createApp: createAppFresh } = await import('../../server/index.js');
  const { config: configFresh } = await import('../../server/config/index.js');
  app = createAppFresh();
  SESSION_SECRET = configFresh.sessionSecret;

  // Verify test environment: reject production
  if (configFresh.isProduction) {
    throw new Error('Test cannot run in production environment');
  }

  // Clean up any leftover test data from previous interrupted runs
  await deleteTestOrders();
  await deleteTestUsers();
  await deleteTestCustomers();
  await deleteMedia();
  await deleteProduct();

  // Compute original ZIP SHA-256 for comparison
  originalZipSha256 = await computeFileSha256(ORIGINAL_ZIP_PATH);

  // Insert the Halden Peaks product with a unique SKU/slug to avoid conflicts
  await insertProduct();

  // Insert media row so the download endpoint can resolve it
  await insertMedia();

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

  // Create test customer users
  const user1Id = await insertUser(TEST_USER_EMAIL_1, 'customer');
  const user2Id = await insertUser(TEST_USER_EMAIL_2, 'customer');

  // Generate JWTs
  token1 = makeToken(user1Id, TEST_USER_EMAIL_1, 'customer', 1);
  token2 = makeToken(user2Id, TEST_USER_EMAIL_2, 'customer', 1);
});

afterAll(async () => {
  // Clean up test orders (and their order_items via CASCADE)
  await deleteTestOrders();
  // Clean up test media rows
  await deleteMedia();
  // Clean up test product
  await deleteProduct();
  // Clean up test users
  await deleteTestUsers();
  // Clean up test customers
  await deleteTestCustomers();
});

describe('E2E: Test payment adapter → paid entitlement → ZIP download', () => {
  it('creates an order with unpaid status, denies ZIP download, pays via test adapter, then verifies ZIP integrity', async () => {
    // 1. Create order for HOOD-E2E-001
    const createRes = await request(app)
      .post('/api/orders')
      .send({
        customerName: 'E2E Test Customer 1',
        customerPhone: '09123456789',
        customerEmail: TEST_USER_EMAIL_1,
        customerAddress: 'تهران، خیابان تست، پلاک ۱',
        productName: 'Halden Peaks Residences',
        quantity: 1,
        amount: 30000000,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۱۵',
        trackingNumber: 'TRACK-E2E-001',
        destinationCard: '1234567890123456',
        receiptFileName: undefined,
        receiptPreviewUrl: undefined,
        paymentMethod: 'کارت به کارت',
        shippingMethod: 'تحویل آنی دیجیتال',
        adminNote: 'E2E test order',
        items: [
          {
            productId: PRODUCT_ID,
            productName: 'Halden Peaks Residences',
            productModel: 'Premium Website Template',
            productSku: 'HOOD-E2E-001',
            quantity: 1,
            unitPriceCents: 3000000000,
            snapshotData: null,
          },
        ],
      });
    expect(createRes.status).toBe(201);
    orderId1 = createRes.body.data.id;
    expect(createRes.body.data.paymentStatus).toBe('pending');
    expect(createRes.body.data.orderStatus).toBe('reviewing');

    // 2. ZIP download should be denied (unpaid)
    const downloadDeniedRes = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token');
    expect(downloadDeniedRes.status).toBe(403);

    // 3. Confirm payment via test adapter
    const payRes = await request(app)
      .post('/api/payments/test/confirm')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ orderId: orderId1 });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.status).toBe('verified');
    expect(payRes.body.data.source).toBe('test_adapter');

    // 4. Start server on a random port and download ZIP via fetch (raw bytes)
    const server = app.listen(0);
    const port = (server.address() as any).port;
    try {
      const downloadedBuffer = await downloadZip(port, `sessionToken=${token1}; csrfToken=test-csrf-token`);
      const downloadedSha256 = createHash('sha256').update(downloadedBuffer).digest('hex');

      // Verify SHA-256 matches original
      expect(downloadedSha256).toBe(ORIGINAL_SHA256);
      expect(downloadedSha256).toBe(originalZipSha256);
      expect(downloadedBuffer.length).toBeGreaterThan(0);
    } finally {
      server.close();
    }
  });

  it('denies ZIP download to a different customer who did not purchase', async () => {
    const downloadRes = await request(app)
      .get(`/api/products/${PRODUCT_ID}/media/${ZIP_MEDIA_ID}/download`)
      .set('Cookie', `sessionToken=${token2}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token');
    expect(downloadRes.status).toBe(403);
  });

  it('denies test payment adapter to anonymous users (no token)', async () => {
    const payRes = await request(app)
      .post('/api/payments/test/confirm')
      .send({ orderId: orderId1 });
    expect(payRes.status).toBe(401);
  });

  it('denies test payment adapter to a customer who does not own the order', async () => {
    // Create a second order owned by user2
    const createRes2 = await request(app)
      .post('/api/orders')
      .set('Cookie', `sessionToken=${token2}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        customerName: 'E2E Test Customer 2',
        customerPhone: '09123456790',
        customerEmail: TEST_USER_EMAIL_2,
        customerAddress: 'تهران، خیابان تست، پلاک ۲',
        productName: 'Halden Peaks Residences',
        quantity: 1,
        amount: 30000000,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۱۵',
        trackingNumber: 'TRACK-E2E-002',
        destinationCard: '1234567890123457',
        receiptFileName: undefined,
        receiptPreviewUrl: undefined,
        paymentMethod: 'کارت به کارت',
        shippingMethod: 'تحویل آنی دیجیتال',
        adminNote: 'E2E test order 2',
        items: [
          {
            productId: PRODUCT_ID,
            productName: 'Halden Peaks Residences',
            productModel: 'Premium Website Template',
            productSku: 'HOOD-E2E-001',
            quantity: 1,
            unitPriceCents: 3000000000,
            snapshotData: null,
          },
        ],
      });
    expect(createRes2.status).toBe(201);
    orderId2 = createRes2.body.data.id;

    // User1 tries to pay user2's order → should be forbidden
    const payRes = await request(app)
      .post('/api/payments/test/confirm')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ orderId: orderId2 });
    expect(payRes.status).toBe(403);
  });

  it('denies test payment adapter for an already-paid order (no double payment)', async () => {
    // Create a third order owned by user1
    const createRes3 = await request(app)
      .post('/api/orders')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        customerName: 'E2E Test Customer 3',
        customerPhone: '09123456791',
        customerEmail: TEST_USER_EMAIL_1,
        customerAddress: 'تهران، خیابان تست، پلاک ۳',
        productName: 'Halden Peaks Residences',
        quantity: 1,
        amount: 30000000,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۱۵',
        trackingNumber: 'TRACK-E2E-003',
        destinationCard: '1234567890123458',
        receiptFileName: undefined,
        receiptPreviewUrl: undefined,
        paymentMethod: 'کارت به کارت',
        shippingMethod: 'تحویل آنی دیجیتال',
        adminNote: 'E2E test order 3',
        items: [
          {
            productId: PRODUCT_ID,
            productName: 'Halden Peaks Residences',
            productModel: 'Premium Website Template',
            productSku: 'HOOD-E2E-001',
            quantity: 1,
            unitPriceCents: 3000000000,
            snapshotData: null,
          },
        ],
      });
    expect(createRes3.status).toBe(201);
    const orderId3 = createRes3.body.data.id;

    // First payment succeeds
    const payRes1 = await request(app)
      .post('/api/payments/test/confirm')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ orderId: orderId3 });
    expect(payRes1.status).toBe(200);

    // Second payment on the same order → already paid
    const payRes2 = await request(app)
      .post('/api/payments/test/confirm')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ orderId: orderId3 });
    expect(payRes2.status).toBe(400);
    expect(payRes2.body.error.code).toBe('ALREADY_PAID');
  });

  it('denies test payment adapter when order is not in a payable state', async () => {
    // Create a fourth order owned by user1
    const createRes4 = await request(app)
      .post('/api/orders')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        customerName: 'E2E Test Customer 4',
        customerPhone: '09123456792',
        customerEmail: TEST_USER_EMAIL_1,
        customerAddress: 'تهران، خیابان تست، پلاک ۴',
        productName: 'Halden Peaks Residences',
        quantity: 1,
        amount: 30000000,
        date: '۱۴۰۵/۰۹/۲۶',
        time: '۱۲:۱۵',
        trackingNumber: 'TRACK-E2E-004',
        destinationCard: '1234567890123459',
        receiptFileName: undefined,
        receiptPreviewUrl: undefined,
        paymentMethod: 'کارت به کارت',
        shippingMethod: 'تحویل آنی دیجیتال',
        adminNote: 'E2E test order 4',
        items: [
          {
            productId: PRODUCT_ID,
            productName: 'Halden Peaks Residences',
            productModel: 'Premium Website Template',
            productSku: 'HOOD-E2E-001',
            quantity: 1,
            unitPriceCents: 3000000000,
            snapshotData: null,
          },
        ],
      });
    expect(createRes4.status).toBe(201);
    const orderId4 = createRes4.body.data.id;

    // Force the order into a non-reviewing state directly in the DB
    await query(`UPDATE orders SET order_status = 'cancelled' WHERE id = $1`, [orderId4]);

    // Payment on a non-reviewing order → invalid state
    const payRes = await request(app)
      .post('/api/payments/test/confirm')
      .set('Cookie', `sessionToken=${token1}; csrfToken=test-csrf-token`)
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ orderId: orderId4 });
    expect(payRes.status).toBe(400);
    expect(payRes.body.error.code).toBe('INVALID_STATE');
  });
});
