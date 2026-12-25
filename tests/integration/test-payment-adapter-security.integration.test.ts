import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import type { Application } from 'express';

// Snapshot of the original environment so each test runs in isolation.
const ORIGINAL_ENV = { ...process.env };

function restoreEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) {
      delete process.env[key];
    }
  }
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    process.env[key] = value;
  }
}

beforeEach(() => {
  restoreEnv();
  vi.resetModules();
});

afterEach(() => {
  restoreEnv();
  vi.resetModules();
});

function baseEnv(): Record<string, string> {
  return {
    NODE_ENV: 'development',
    DATABASE_URL: 'postgresql://postgres@localhost:5432/hood',
    SESSION_SECRET: 'test-secret-do-not-use-in-production',
    PORT: '3001',
  };
}

async function buildApp(envOverrides: Record<string, string | undefined> = {}): Promise<Application> {
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  vi.resetModules();
  const { createApp } = await import('../../server/index.js');
  return createApp();
}

async function attemptPayment(app: Application): Promise<import('supertest').Response> {
  return request(app)
    .post('/api/payments/test/confirm')
    .send({ orderId: '00000000-0000-0000-0000-000000000000' });
}

describe('Security: test payment adapter local-only enforcement', () => {
  it('1. Local environment + explicit flag → adapter available (route mounted)', async () => {
    const app = await buildApp({ ...baseEnv(), HOOD_TEST_ADAPTER_ENABLED: 'true' });
    // Route is mounted: authenticate middleware runs and returns 401 for
    // anonymous requests (instead of 404 which means route not mounted).
    const res = await attemptPayment(app);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('2. Local environment + missing flag → 404', async () => {
    const app = await buildApp({ ...baseEnv(), HOOD_TEST_ADAPTER_ENABLED: undefined });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('3. Vercel Preview + explicit flag → 404', async () => {
    const app = await buildApp({
      ...baseEnv(),
      HOOD_TEST_ADAPTER_ENABLED: 'true',
      VERCEL_ENV: 'preview',
    });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('4. Vercel Production + explicit flag → 404', async () => {
    const app = await buildApp({
      ...baseEnv(),
      NODE_ENV: 'production',
      HOOD_TEST_ADAPTER_ENABLED: 'true',
      VERCEL_ENV: 'production',
    });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('5. VERCEL=1 + explicit flag → 404', async () => {
    const app = await buildApp({
      ...baseEnv(),
      HOOD_TEST_ADAPTER_ENABLED: 'true',
      VERCEL: '1',
    });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('6. CI environment + explicit flag → 404', async () => {
    const app = await buildApp({
      ...baseEnv(),
      HOOD_TEST_ADAPTER_ENABLED: 'true',
      CI: 'true',
    });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('7. Remote (non-localhost) database + explicit flag → 404', async () => {
    const app = await buildApp({
      ...baseEnv(),
      HOOD_TEST_ADAPTER_ENABLED: 'true',
      DATABASE_URL: 'postgresql://user:password@remote-db.example.com:5432/hood',
    });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('8. Production database (remote host) + explicit flag → 404', async () => {
    const app = await buildApp({
      ...baseEnv(),
      NODE_ENV: 'production',
      HOOD_TEST_ADAPTER_ENABLED: 'true',
      DATABASE_URL: 'postgresql://user:password@prod-db.supabase.co:5432/postgres',
    });
    const res = await attemptPayment(app);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('9. Anonymous request to mounted adapter → rejected (401)', async () => {
    const app = await buildApp({ ...baseEnv(), HOOD_TEST_ADAPTER_ENABLED: 'true' });
    const res = await attemptPayment(app);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
