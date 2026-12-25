import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const { mockQuery, dbState } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  dbState: {
    sessionRow: null as any,
    queryShouldThrow: false,
  },
}));

vi.mock('../../server/config/index', () => ({
  config: {
    port: 3001,
    nodeEnv: 'test',
    databaseUrl: 'postgresql://test:test@localhost:5432/test',
    sessionSecret: 'test-secret-key-for-testing-only',
    sessionMaxAge: 86400000,
    bcryptCost: 12,
    frontendUrl: 'http://localhost:3000',
    uploadMaxSize: 5,
    uploadDir: './server/uploads',
    corsOrigin: 'http://localhost:3000',
    rateLimitWindowMs: 900000,
    rateLimitMax: 100,
    authRateLimitMax: 5,
    isProduction: false,
    isServerless: false,
  },
  envValidation: { valid: true, missing: [] },
}));

vi.mock('../../server/utils/db', () => ({
  query: mockQuery,
  getClient: vi.fn(),
  transaction: vi.fn(),
  closePool: vi.fn(),
  pool: { totalCount: 0, idleCount: 0, waitingCount: 0, end: vi.fn() },
  getPoolInfo: vi.fn(() => ({ totalCount: 0, idleCount: 0, waitingCount: 0 })),
}));

import { createApp } from '../../server/index';

const app = createApp();
const SESSION_SECRET = 'test-secret-key-for-testing-only';

const ADMIN_ID = '5ecd8094-84bc-4d13-9a69-6b2f003a4b72';
const CUSTOMER_ID = '7bbff25c-e3e3-42cf-abbd-4aa4d7593e35';

function signToken(overrides: Record<string, unknown> = {}) {
  return jwt.sign(
    {
      id: ADMIN_ID,
      email: null,
      role: 'super_admin',
      sessionVersion: 1,
      ...overrides,
    },
    SESSION_SECRET,
    { expiresIn: '1h' }
  );
}

function authCookies(token: string) {
  return [`sessionToken=${token}`, 'csrfToken=test-csrf-token'];
}

const productBody = {
  name: 'Auth Test Product',
  model: 'Test',
  sku: 'AUTH-TEST-001',
  category: 'ea0ad1ef-3d73-4794-8721-15ea283572cd',
  shortDescription: 'Test',
  fullDescription: '',
  price: 1000,
  discountPrice: null,
  stock: 1,
  status: 'draft',
  featured: false,
  bestseller: false,
  isNew: true,
  telegramLink: '',
  seoTitle: 'Auth Test',
  slug: 'auth-test-product',
  metaDescription: 'Test',
  livePreviewUrl: '',
};

beforeEach(() => {
  vi.clearAllMocks();
  dbState.sessionRow = null;
  dbState.queryShouldThrow = false;
  mockQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
    if (dbState.queryShouldThrow) {
      throw new Error('simulated database error');
    }
    // Session resolution query
    if (typeof sql === 'string' && sql.includes('session_version') && sql.includes('FROM users')) {
      return dbState.sessionRow
        ? { rows: [dbState.sessionRow], rowCount: 1 }
        : { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });
});

describe('POST /api/products — authorization', () => {
  it('returns 401 for anonymous requests (no token)', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Content-Type', 'application/json')
      .send(productBody);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 (not 500) when JWT contains an invalid user ID that causes a DB error', async () => {
    dbState.queryShouldThrow = true;
    const token = signToken({ id: 'not-a-uuid', role: 'customer' });
    const res = await request(app)
      .post('/api/products')
      .set('Cookie', authCookies(token))
      .set('X-CSRF-Token', 'test-csrf-token')
      .send(productBody);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 when JWT user does not exist in database', async () => {
    dbState.sessionRow = null;
    const token = signToken({ id: '00000000-0000-0000-0000-000000000000', role: 'customer' });
    const res = await request(app)
      .post('/api/products')
      .set('Cookie', authCookies(token))
      .set('X-CSRF-Token', 'test-csrf-token')
      .send(productBody);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 for authenticated customer without admin privileges', async () => {
    dbState.sessionRow = {
      email: 'customer@example.com',
      role: 'customer',
      session_version: 1,
    };
    const token = signToken({ id: CUSTOMER_ID, role: 'customer' });
    const res = await request(app)
      .post('/api/products')
      .set('Cookie', authCookies(token))
      .set('X-CSRF-Token', 'test-csrf-token')
      .send(productBody);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows super_admin to proceed past authorization (not 401/403/500)', async () => {
    dbState.sessionRow = {
      email: null,
      role: 'super_admin',
      session_version: 1,
    };
    const token = signToken({ id: ADMIN_ID, role: 'super_admin' });
    const res = await request(app)
      .post('/api/products')
      .set('Cookie', authCookies(token))
      .set('X-CSRF-Token', 'test-csrf-token')
      .send(productBody);
    // Super_admin passes authorization; may get 422 (validation) or 201/409,
    // but must NOT get 401, 403, or 500.
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(500);
  });
});
