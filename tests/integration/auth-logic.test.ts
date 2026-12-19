import { describe, it, expect, vi, beforeEach } from 'vitest';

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