import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const { mockQuery, dbState } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  dbState: {
    authRow: null as any,
    products: [] as any[],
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

function signToken(overrides: Record<string, unknown> = {}) {
  return jwt.sign(
    {
      id: 'user-1',
      email: 'owner@example.com',
      role: 'super_admin',
      sessionVersion: 12,
      ...overrides,
    },
    SESSION_SECRET,
    { expiresIn: '1h' }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  dbState.authRow = {
    email: 'owner@example.com',
    role: 'super_admin',
    session_version: 12,
  };
  mockQuery.mockImplementation(async (sql: string) => {
    if (typeof sql === 'string' && sql.includes('session_version') && sql.includes('FROM users')) {
      return dbState.authRow
        ? { rows: [dbState.authRow], rowCount: 1 }
        : { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });
});

describe('Product media admin gates', () => {
  it('rejects unauthenticated media list requests with 401', async () => {
    const res = await request(app).get('/api/products/11111111-1111-1111-1111-111111111111/media');
    expect(res.status).toBe(401);
  });

  it('rejects customer-role tokens on media list with 403', async () => {
    dbState.authRow = { email: 'buyer@example.com', role: 'customer', session_version: 12 };

    const res = await request(app)
      .get('/api/products/11111111-1111-1111-1111-111111111111/media')
      .set('Cookie', [`sessionToken=${signToken({ role: 'customer', email: 'buyer@example.com' })}`]);

    expect(res.status).toBe(403);
  });

  it('rejects unauthenticated media delete with 401', async () => {
    const res = await request(app).delete(
      '/api/products/11111111-1111-1111-1111-111111111111/media/22222222-2222-2222-2222-222222222222'
    );
    expect(res.status).toBe(401);
  });
});
