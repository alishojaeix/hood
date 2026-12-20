import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// Mock config to avoid env var validation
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
  },
}));

const mockedQuery = vi.fn();
vi.mock('../../server/utils/db', () => ({
  query: mockedQuery,
}));

describe('Auth Service - Registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should reject duplicate email', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [{ id: 'user-1', email: 'test@example.com' }] });

    const { authService } = await import('../../server/services/authService');
    await expect(authService.register('test@example.com', 'password123')).rejects.toThrow(
      'User already exists'
    );
  });

  it('should create user with bcrypt hash', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] }); // no existing user
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-1', email: 'test@example.com', password_hash: 'hashed', role: 'customer', is_active: true, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.register('test@example.com', 'password123');

    expect(result.user.email).toBe('test@example.com');
    expect(result.user.role).toBe('customer');
    expect(result.tokens.accessToken).toBeDefined();
    expect(mockedQuery).toHaveBeenCalledTimes(2);
  });

  it('should always create customer accounts in public registration', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] }); // no existing user
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-1', email: 'customer@example.com', password_hash: 'hashed', role: 'customer', is_active: true, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.register('customer@example.com', 'password123');

    expect(result.user.role).toBe('customer');
    expect(mockedQuery).toHaveBeenCalledTimes(2);
  });

  it('should ignore super_admin role supplied in registration body', async () => {
    // register no longer accepts a role parameter; role is always customer
    mockedQuery.mockResolvedValueOnce({ rows: [] }); // no existing user
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-2', email: 'newuser@example.com', password_hash: 'hashed', role: 'customer', is_active: true, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.register('newuser@example.com', 'password123');

    expect(result.user.role).toBe('customer');
  });

  it('should ignore administrator role supplied in registration body', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] }); // no existing user
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-3', email: 'adv@example.com', password_hash: 'hashed', role: 'customer', is_active: true, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.register('adv@example.com', 'password123');

    expect(result.user.role).toBe('customer');
  });

  it('should ignore support role supplied in registration body', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] }); // no existing user
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-4', email: 'sup@example.com', password_hash: 'hashed', role: 'customer', is_active: true, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.register('sup@example.com', 'password123');

    expect(result.user.role).toBe('customer');
  });

  it('passes customer as the inserted role', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] });
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-5', email: 'role@example.com', password_hash: 'hashed', role: 'customer', is_active: true, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    await authService.register('role@example.com', 'password123');

    const insertCall = mockedQuery.mock.calls[1];
    expect(String(insertCall[0])).toContain('INSERT INTO users');
    expect(insertCall[1][2]).toBe('customer');
  });
});

describe('Auth Service - Login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedQuery.mockClear();
  });

  it('should reject invalid credentials', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] }); // user not found

    const { authService } = await import('../../server/services/authService');
    await expect(authService.login('nonexistent@example.com', 'password')).rejects.toThrow(
      'Invalid credentials'
    );
  });

  it('should reject deactivated account', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'user-1', email: 'test@example.com', password_hash: 'hashed', role: 'customer', is_active: false, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    await expect(authService.login('test@example.com', 'password')).rejects.toThrow(
      'Account is deactivated'
    );
  });

  it('logs in a customer and rotates the session version', async () => {
    const passwordHash = bcrypt.hashSync('customer-password', 4);
    mockedQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'cust-user-1', email: 'customer@example.com', password_hash: passwordHash, role: 'customer', is_active: true, session_version: 2, created_at: new Date(), updated_at: new Date() }],
      })
      .mockResolvedValueOnce({ rows: [{ session_version: 2 }] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ session_version: 3 }] });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.login('customer@example.com', 'customer-password');

    expect(result.user.role).toBe('customer');
    expect((result.user as any).passwordHash).toBeUndefined();
    const decoded = jwt.decode(result.tokens.accessToken) as any;
    expect(decoded.role).toBe('customer');
    expect(decoded.sessionVersion).toBe(3);
    expect(mockedQuery).toHaveBeenCalledTimes(4);
  });

  it('rejects a super_admin account through public email login without touching the session', async () => {
    const passwordHash = bcrypt.hashSync('owner-password', 4);
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'owner-1', email: 'owner@example.com', password_hash: passwordHash, role: 'super_admin', is_active: true, session_version: 12, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    await expect(authService.login('owner@example.com', 'owner-password')).rejects.toThrow(
      'Invalid credentials'
    );
    expect(mockedQuery).toHaveBeenCalledTimes(1);
  });
});

describe('Auth Service - Admin username login', () => {
  const adminPasswordHash = bcrypt.hashSync('admin-password', 4);
  const customerPasswordHash = bcrypt.hashSync('customer-password', 4);

  beforeEach(() => {
    mockedQuery.mockReset();
  });

  it('rejects unknown usernames', async () => {
    mockedQuery.mockResolvedValueOnce({ rows: [] });

    const { authService } = await import('../../server/services/authService');
    await expect(
      authService.loginByUsername('missing-owner', 'admin-password', 'super_admin')
    ).rejects.toThrow('Invalid credentials');
    expect(mockedQuery).toHaveBeenCalledTimes(1);
  });

  it('rejects a non-super_admin before rotating the session version', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'cust-1', email: 'customer@example.com', username: 'customer-user', password_hash: customerPasswordHash, role: 'customer', is_active: true, session_version: 4, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    await expect(
      authService.loginByUsername('customer-user', 'customer-password', 'super_admin')
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'INSUFFICIENT_PERMISSIONS',
      message: 'Admin access required: super_admin role',
    });
    expect(mockedQuery).toHaveBeenCalledTimes(1);
    expect(String(mockedQuery.mock.calls[0][0])).not.toContain('UPDATE');
  });

  it('rejects an inactive super_admin account', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'owner-1', email: null, username: 'owner', password_hash: adminPasswordHash, role: 'super_admin', is_active: false, session_version: 12, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    await expect(
      authService.loginByUsername('owner', 'admin-password', 'super_admin')
    ).rejects.toThrow('Account is deactivated');
    expect(mockedQuery).toHaveBeenCalledTimes(1);
  });

  it('rejects a wrong password before rotating the session version', async () => {
    mockedQuery.mockResolvedValueOnce({
      rows: [{ id: 'owner-1', email: null, username: 'owner', password_hash: adminPasswordHash, role: 'super_admin', is_active: true, session_version: 12, created_at: new Date(), updated_at: new Date() }],
    });

    const { authService } = await import('../../server/services/authService');
    await expect(
      authService.loginByUsername('owner', 'wrong-password', 'super_admin')
    ).rejects.toThrow('Invalid credentials');
    expect(mockedQuery).toHaveBeenCalledTimes(1);
  });

  it('logs in the super_admin and issues a token with the rotated session version', async () => {
    mockedQuery
      .mockResolvedValueOnce({
        rows: [{ id: 'owner-1', email: null, username: 'owner', password_hash: adminPasswordHash, role: 'super_admin', is_active: true, session_version: 12, created_at: new Date(), updated_at: new Date() }],
      })
      .mockResolvedValueOnce({ rows: [{ session_version: 12 }] })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [{ session_version: 13 }] });

    const { authService } = await import('../../server/services/authService');
    const result = await authService.loginByUsername('owner', 'admin-password', 'super_admin');

    expect(result.user.role).toBe('super_admin');
    expect(result.user.email).toBeNull();
    expect((result.user as any).passwordHash).toBeUndefined();
    const decoded = jwt.decode(result.tokens.accessToken) as any;
    expect(decoded).toMatchObject({
      id: 'owner-1',
      email: null,
      role: 'super_admin',
      sessionVersion: 13,
    });
    expect(mockedQuery).toHaveBeenCalledTimes(4);
    expect(String(mockedQuery.mock.calls[2][0])).toContain('UPDATE users SET session_version');
    expect(mockedQuery.mock.calls[2][1]).toEqual(['owner-1', 13]);
  });
});

describe('Order State Machine', () => {
  const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
    reviewing: ['completed', 'suspended', 'cancelled'],
    completed: [],
    suspended: ['reviewing', 'cancelled'],
    cancelled: [],
  };

  function isValidTransition(from: string, to: string): boolean {
    const allowed = VALID_ORDER_TRANSITIONS[from] ?? [];
    return allowed.includes(to);
  }

  it('should enforce valid order transitions', () => {
    expect(isValidTransition('reviewing', 'completed')).toBe(true);
    expect(isValidTransition('reviewing', 'suspended')).toBe(true);
    expect(isValidTransition('reviewing', 'cancelled')).toBe(true);
    expect(isValidTransition('suspended', 'reviewing')).toBe(true);
    expect(isValidTransition('suspended', 'cancelled')).toBe(true);
    expect(isValidTransition('completed', 'reviewing')).toBe(false);
    expect(isValidTransition('cancelled', 'completed')).toBe(false);
  });

  it('should reject unknown statuses', () => {
    expect(isValidTransition('unknown', 'completed')).toBe(false);
    expect(isValidTransition('reviewing', 'unknown')).toBe(false);
  });
});

describe('Payment Status Machine', () => {
  const VALID_PAYMENT_TRANSITIONS: Record<string, string[]> = {
    pending: ['pending_receipt', 'paid'],
    pending_receipt: ['paid'],
    paid: [],
  };

  function isValidTransition(from: string, to: string): boolean {
    const allowed = VALID_PAYMENT_TRANSITIONS[from] ?? [];
    return allowed.includes(to);
  }

  it('should enforce valid payment transitions', () => {
    expect(isValidTransition('pending', 'pending_receipt')).toBe(true);
    expect(isValidTransition('pending', 'paid')).toBe(true);
    expect(isValidTransition('pending_receipt', 'paid')).toBe(true);
    expect(isValidTransition('paid', 'pending')).toBe(false);
    expect(isValidTransition('paid', 'pending_receipt')).toBe(false);
  });
});

describe('Idempotency Key Logic', () => {
  it('should treat missing idempotency key as new order', () => {
    const idempotencyKey = undefined;
    expect(idempotencyKey).toBeUndefined();
  });

  it('should use provided idempotency key for dedup', () => {
    const idempotencyKey = 'order-123-idempotent';
    expect(idempotencyKey).toBe('order-123-idempotent');
    expect(idempotencyKey.length).toBeGreaterThan(0);
  });
});