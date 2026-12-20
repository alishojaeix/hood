import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import * as bcrypt from 'bcryptjs';

const { mockQuery, dbState } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  dbState: {
    authRow: null as any,
    usernameRow: null as any,
    emailRow: null as any,
    sessionVersion: 12,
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
  pool: {
    totalCount: 0,
    idleCount: 0,
    waitingCount: 0,
    end: vi.fn(),
  },
  getPoolInfo: vi.fn(() => ({ totalCount: 0, idleCount: 0, waitingCount: 0 })),
}));

import { createApp } from '../../server/index';
import { normalizeDate } from '../../server/controllers/discountController';

const app = createApp();
const SESSION_SECRET = 'test-secret-key-for-testing-only';
const OLD_OWNER_HASH = bcrypt.hashSync('admin-password', 4);
const OLD_CUSTOMER_HASH = bcrypt.hashSync('customer-password', 4);

function signToken(overrides: Record<string, unknown> = {}) {
  return jwt.sign(
    {
      id: 'owner-1',
      email: 'owner@example.com',
      role: 'super_admin',
      sessionVersion: 12,
      ...overrides,
    },
    SESSION_SECRET,
    { expiresIn: '1h' }
  );
}

function rowResult(rows: any[], rowCount = rows.length) {
  return { rows, rowCount };
}

beforeEach(() => {
  dbState.authRow = {
    email: 'owner@example.com',
    role: 'super_admin',
    session_version: 12,
  };
  dbState.usernameRow = null;
  dbState.emailRow = null;
  dbState.sessionVersion = 12;
  mockQuery.mockReset();
  mockQuery.mockImplementation(async (text: unknown, params?: unknown[]) => {
    const sql = String(text);
    if (/SELECT email, role, session_version FROM users WHERE id = \$1 AND is_active = true/.test(sql)) {
      return rowResult(dbState.authRow ? [dbState.authRow] : []);
    }
    if (/SELECT \* FROM users WHERE username = \$1/.test(sql)) {
      return rowResult(dbState.usernameRow ? [dbState.usernameRow] : []);
    }
    if (/SELECT \* FROM users WHERE email = \$1/.test(sql)) {
      return rowResult(dbState.emailRow ? [dbState.emailRow] : []);
    }
    if (/SELECT session_version FROM users WHERE id = \$1/.test(sql)) {
      return rowResult([{ session_version: dbState.sessionVersion }]);
    }
    if (/UPDATE users SET session_version = \$2 WHERE id = \$1/.test(sql)) {
      dbState.sessionVersion = Number(params?.[1]);
      return rowResult([], 1);
    }
    if (/INSERT INTO audit_logs/.test(sql)) {
      return rowResult([], 0);
    }
    if (/SELECT COUNT\(\*\) FROM products p/.test(sql)) {
      return rowResult([{ count: '0' }]);
    }
    if (/FROM products p/.test(sql)) {
      return rowResult([]);
    }
    if (/SELECT \* FROM categories WHERE id = \$1/.test(sql)) {
      return rowResult([]);
    }
    if (/DELETE FROM discount_codes WHERE id = \$1/.test(sql)) {
      return rowResult([], 0);
    }
    return rowResult([], 0);
  });
});

describe('Admin login route role gate', () => {
  it('rejects a customer account at /api/auth/admin-login without setting a session cookie', async () => {
    dbState.usernameRow = {
      id: 'customer-1',
      email: 'customer@example.com',
      username: 'customer-user',
      password_hash: OLD_CUSTOMER_HASH,
      role: 'customer',
      is_active: true,
      session_version: 3,
    };

    const res = await request(app)
      .post('/api/auth/admin-login')
      .set('X-Forwarded-For', '10.10.0.1')
      .send({ username: 'customer-user', password: 'customer-password' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(res.headers['set-cookie'] ?? []).not.toEqual(
      expect.arrayContaining([expect.stringContaining('sessionToken=')])
    );
    const updates = mockQuery.mock.calls.filter(([sql]) =>
      String(sql).includes('UPDATE users SET session_version')
    );
    expect(updates).toHaveLength(0);
  });

  it('logs in the active super_admin and sets session + CSRF cookies and token', async () => {
    dbState.usernameRow = {
      id: 'owner-1',
      email: null,
      username: 'owner',
      password_hash: OLD_OWNER_HASH,
      role: 'super_admin',
      is_active: true,
      session_version: 12,
    };

    const res = await request(app)
      .post('/api/auth/admin-login')
      .set('X-Forwarded-For', '10.10.0.2')
      .send({ username: 'owner', password: 'admin-password' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe('super_admin');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(typeof res.body.csrfToken).toBe('string');
    expect(res.body.csrfToken.length).toBeGreaterThan(16);
    const cookies = (res.headers['set-cookie'] ?? []) as unknown as string[];
    expect(cookies.some((cookie) => cookie.startsWith('sessionToken='))).toBe(true);
    expect(cookies.some((cookie) => cookie.startsWith('csrfToken='))).toBe(true);
    expect(dbState.sessionVersion).toBe(13);
  });

  it('rejects a super_admin using the public email/password login', async () => {
    dbState.emailRow = {
      id: 'owner-1',
      email: 'owner@example.com',
      password_hash: OLD_OWNER_HASH,
      role: 'super_admin',
      is_active: true,
      session_version: 12,
    };

    const res = await request(app)
      .post('/api/auth/login')
      .set('X-Forwarded-For', '10.10.0.3')
      .send({ email: 'owner@example.com', password: 'admin-password' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_ERROR');
    expect(res.headers['set-cookie'] ?? []).not.toEqual(
      expect.arrayContaining([expect.stringContaining('sessionToken=')])
    );
    const updates = mockQuery.mock.calls.filter(([sql]) =>
      String(sql).includes('UPDATE users SET session_version')
    );
    expect(updates).toHaveLength(0);
  });
});

describe('Admin mutation CSRF protection', () => {
  it('rejects a cookie-authenticated admin mutation when CSRF cookie is missing', async () => {
    const res = await request(app)
      .patch('/api/customers/cust-1')
      .set('Cookie', [`sessionToken=${signToken()}`])
      .send({ status: 'active' });

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({
      code: 'CSRF_ERROR',
      message: 'CSRF token missing from cookie',
    });
    expect(mockQuery).toHaveBeenCalledTimes(1); // only authentication lookup
  });

  it('rejects a cookie-authenticated admin mutation when CSRF header is missing', async () => {
    const res = await request(app)
      .patch('/api/customers/cust-1')
      .set('Cookie', [`sessionToken=${signToken()}`, 'csrfToken=csrf-abc'])
      .send({ status: 'active' });

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({
      code: 'CSRF_ERROR',
      message: 'CSRF token missing from header',
    });
  });

  it('rejects a cookie-authenticated admin mutation when CSRF tokens differ', async () => {
    const res = await request(app)
      .patch('/api/customers/cust-1')
      .set('Cookie', [`sessionToken=${signToken()}`, 'csrfToken=csrf-abc'])
      .set('X-CSRF-Token', 'csrf-wrong')
      .send({ status: 'active' });

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({
      code: 'CSRF_ERROR',
      message: 'Invalid CSRF token',
    });
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('allows a cookie-authenticated admin mutation with matching CSRF tokens', async () => {
    const res = await request(app)
      .delete('/api/discounts/does-not-exist')
      .set('Cookie', [`sessionToken=${signToken()}`, 'csrfToken=csrf-abc'])
      .set('X-CSRF-Token', 'csrf-abc');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('allows Bearer-only admin API mutations without CSRF cookies', async () => {
    const res = await request(app)
      .delete('/api/discounts/does-not-exist')
      .set('Authorization', `Bearer ${signToken()}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects a customer role on admin mutations even with valid CSRF', async () => {
    dbState.authRow = {
      email: 'customer@example.com',
      role: 'customer',
      session_version: 12,
    };
    const token = signToken({ id: 'customer-1', email: 'customer@example.com', role: 'customer' });
    const res = await request(app)
      .patch('/api/customers/cust-1')
      .set('Cookie', [`sessionToken=${token}`, 'csrfToken=csrf-abc'])
      .set('X-CSRF-Token', 'csrf-abc')
      .send({ status: 'active' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('rejects a cookie session whose version no longer matches the database', async () => {
    dbState.authRow = {
      email: 'owner@example.com',
      role: 'super_admin',
      session_version: 13,
    };
    const res = await request(app)
      .patch('/api/customers/cust-1')
      .set('Cookie', [`sessionToken=${signToken()}`, 'csrfToken=csrf-abc'])
      .set('X-CSRF-Token', 'csrf-abc')
      .send({ status: 'active' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid customer lastOrderDate after passing auth and CSRF', async () => {
    const res = await request(app)
      .patch('/api/customers/cust-1')
      .set('Cookie', [`sessionToken=${signToken()}`, 'csrfToken=csrf-abc'])
      .set('X-CSRF-Token', 'csrf-abc')
      .send({ lastOrderDate: '2026-02-31' });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Invalid lastOrderDate',
    });
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });
});

describe('Public product optionalAuth revocation', () => {
  it('treats a stale-version token as anonymous so draft products stay hidden', async () => {
    dbState.authRow = {
      email: 'owner@example.com',
      role: 'super_admin',
      session_version: 13,
    };

    const res = await request(app)
      .get('/api/products?status=draft')
      .set('Cookie', [`sessionToken=${signToken()}`]);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('treats legacy staff roles from the database as non-admin', async () => {
    dbState.authRow = {
      email: 'editor@example.com',
      role: 'editor',
      session_version: 12,
    };

    const res = await request(app)
      .get('/api/products?status=draft')
      .set('Cookie', [`sessionToken=${signToken({ role: 'editor' })}`]);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('lets an active super_admin list draft products', async () => {
    const res = await request(app)
      .get('/api/products?status=draft')
      .set('Cookie', [`sessionToken=${signToken()}`]);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.total).toBe(0);
    expect(mockQuery).toHaveBeenCalledTimes(3);
  });
});

describe('Discount date normalization', () => {
  it('normalizes valid ISO dates and rejects impossible/non-ISO dates', () => {
    expect(normalizeDate('2026-01-15')).toBe('2026-01-15');
    expect(normalizeDate('2026-01-15T10:30:00Z')).toBe('2026-01-15');
    expect(normalizeDate('2026-02-31')).toBeNull();
    expect(normalizeDate('2025-02-29')).toBeNull();
    expect(normalizeDate('1404/10/01')).toBeNull();
    expect(normalizeDate('')).toBeNull();
  });
});
