import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryResult } from 'pg';
import { readdirSync, readFileSync } from 'fs';

const { migrationConfigState } = vi.hoisted(() => ({
  migrationConfigState: {
    databaseUrl: 'postgresql://test:test@localhost:5432/test',
  },
}));

vi.mock('../../server/utils/migrationConfig', () => ({
  migrationConfig: {
    get databaseUrl() {
      return migrationConfigState.databaseUrl;
    },
  },
  validateMigrationEnv: vi.fn(() => ({ valid: true, missing: [] })),
  isLocalhostDatabaseUrl: vi.fn((url: string) => url.includes('localhost') || url.includes('127.0.0.1')),
}));

vi.mock('fs', () => ({
  readFileSync: vi.fn(),
  readdirSync: vi.fn(),
}));

// Mock without factory referencing outer variables
vi.mock('../../server/utils/db', () => ({
  query: vi.fn(),
  createPoolFromUrl: vi.fn(),
  closePool: vi.fn(),
  pool: {
    totalCount: 0,
    idleCount: 0,
    waitingCount: 0,
    end: vi.fn(),
  },
}));

import { query, createPoolFromUrl } from '../../server/utils/db';
import {
  runMigrations,
  getMigrationStatus,
  isMigrationApplied,
  getMigrationSummary,
  getAvailableMigrations,
  getUnsafePoolingReason,
  MIGRATION_LOCK_KEY,
  MIGRATION_FILE_PATTERN,
} from '../../server/utils/migrationRunner';

const mockQuery = query as any;
const mockCreatePoolFromUrl = createPoolFromUrl as any;
const mockReaddirSync = readdirSync as any;
const mockReadFileSync = readFileSync as any;

const mockQueryResult: QueryResult = {
  rows: [],
  rowCount: 0,
  command: 'SELECT',
  oid: 0,
  fields: [],
} as unknown as QueryResult;

describe('migrationRunner - Concurrency Protection', () => {
  let releaseMock: any;

  beforeEach(() => {
    migrationConfigState.databaseUrl = 'postgresql://test:test@localhost:5432/test';
    mockQuery.mockReset();
    mockQuery.mockResolvedValue(mockQueryResult);
    mockReaddirSync.mockReset();
    mockReadFileSync.mockReset();
    releaseMock = vi.fn();
    mockCreatePoolFromUrl.mockReset();
    mockCreatePoolFromUrl.mockReturnValue({
      connect: vi.fn().mockResolvedValue({
        query: mockQuery,
        release: releaseMock,
      }),
      end: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('acquires advisory lock before running migrations', async () => {
    await runMigrations();

    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });

  it('releases advisory lock after migrations complete', async () => {
    await runMigrations();

    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });

  it('releases advisory lock when migration fails', async () => {
    // Set up: lock acquire succeeds, ensureMigrationTable succeeds,
    // getAppliedMigrations returns no applied migrations, then migration SQL fails
    mockQuery
      .mockResolvedValueOnce(mockQueryResult) // pg_advisory_lock
      .mockResolvedValueOnce(mockQueryResult) // ensureMigrationTable
      .mockResolvedValueOnce({ rows: [] }) // getAppliedMigrations - no migrations
      .mockRejectedValueOnce(new Error('Migration failed')); // migration SQL fails

    await expect(runMigrations()).rejects.toThrow('Migration failed');

    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });

  it('uses consistent lock key for all lock operations', async () => {
    await runMigrations();

    const lockCalls = mockQuery.mock.calls.filter(
      (call: any) =>
        typeof call[0] === 'string' &&
        call[0].includes('pg_advisory')
    );

    expect(lockCalls.length).toBeGreaterThan(0);
    for (const call of lockCalls) {
      expect(call[1]).toEqual([MIGRATION_LOCK_KEY]);
    }
  });

  it('getMigrationStatus acquires and releases advisory lock', async () => {
    await getMigrationStatus();

    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1)',
      [MIGRATION_LOCK_KEY]
    );
    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });

  it('isMigrationApplied acquires and releases advisory lock', async () => {
    await isMigrationApplied('001_initial.sql');

    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1)',
      [MIGRATION_LOCK_KEY]
    );
    expect(mockQuery).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });

  it('MIGRATION_LOCK_KEY is a consistent integer', () => {
    expect(typeof MIGRATION_LOCK_KEY).toBe('number');
    expect(Number.isInteger(MIGRATION_LOCK_KEY)).toBe(true);
    expect(MIGRATION_LOCK_KEY).toBeGreaterThan(0);
  });

  it('releases the database client after success', async () => {
    await runMigrations();
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('releases the database client after failure', async () => {
    mockQuery.mockRejectedValueOnce(new Error('Migration failed'));

    await expect(runMigrations()).rejects.toThrow('Migration failed');
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('uses the same dedicated client for acquire, work, and release', async () => {
    await runMigrations();

    expect(mockCreatePoolFromUrl).toHaveBeenCalledTimes(1);
    const lockCalls = mockQuery.mock.calls.filter((call: any) =>
      String(call[0]).includes('pg_advisory')
    );
    expect(lockCalls.length).toBe(2);
  });

  it('does not run any migration work when lock acquisition fails', async () => {
    mockQuery.mockRejectedValueOnce(new Error('could not obtain lock'));

    await expect(runMigrations()).rejects.toThrow('could not obtain lock');

    expect(mockQuery).not.toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1)',
      [MIGRATION_LOCK_KEY]
    );
    const ddlCalls = mockQuery.mock.calls.filter((call: any) =>
      String(call[0]).includes('CREATE TABLE IF NOT EXISTS schema_migrations')
    );
    expect(ddlCalls).toHaveLength(0);
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('preserves the original migration error when unlock also fails', async () => {
    mockQuery
      .mockResolvedValueOnce(mockQueryResult)
      .mockResolvedValueOnce(mockQueryResult)
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error('Migration failed'))
      .mockRejectedValueOnce(new Error('unlock exploded'));

    await expect(runMigrations()).rejects.toThrow('Migration failed');
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces the unlock error when migration work succeeded', async () => {
    mockQuery
      .mockResolvedValueOnce(mockQueryResult)
      .mockResolvedValueOnce(mockQueryResult)
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error('unlock exploded'));

    await expect(runMigrations()).rejects.toThrow('unlock exploded');
  });

  it('refuses to run migrations against a transaction-mode pooler (port 6543)', async () => {
    migrationConfigState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:6543/postgres';

    await expect(runMigrations()).rejects.toThrow(/Refusing to run migrations/);

    expect(mockCreatePoolFromUrl).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('detects transaction pooler targets and allows session/direct targets', () => {
    migrationConfigState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
    expect(getUnsafePoolingReason()).toMatch(/transaction-mode pooler/);

    migrationConfigState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:5432/postgres';
    expect(getUnsafePoolingReason()).toBeNull();

    migrationConfigState.databaseUrl = 'postgresql://postgres:pw@127.0.0.1:5432/hood';
    expect(getUnsafePoolingReason({ allowLocalhost: true })).toBeNull();
  });

  it('getMigrationSummary reads status without acquiring a lock', async () => {
    mockQuery.mockResolvedValue({ rows: [] });

    const summary = await getMigrationSummary();

    expect(Array.isArray(summary.applied)).toBe(true);
    expect(Array.isArray(summary.pending)).toBe(true);
    expect(mockQuery).not.toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1)',
      [MIGRATION_LOCK_KEY]
    );
    expect(mockQuery).not.toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });

  it('getMigrationStatus does not lock on a transaction-mode pooler', async () => {
    migrationConfigState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
    mockQuery.mockResolvedValue({ rows: [] });

    await getMigrationStatus();

    expect(mockQuery).not.toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });
});

describe('migrationRunner - Migration Discovery Filter', () => {
  beforeEach(() => {
    migrationConfigState.databaseUrl = 'postgresql://test:test@localhost:5432/test';
    mockReaddirSync.mockReset();
    mockReadFileSync.mockReset();
  });

  it('discovers only numbered migration files matching ^\\d+_.*\\.sql$', () => {
    mockReaddirSync.mockReturnValue([
      { name: '001_initial.sql', isFile: () => true },
      { name: '002_password_reset_tokens.sql', isFile: () => true },
      { name: '013_add_customer_purchases.sql', isFile: () => true },
      { name: 'restore-halden-peaks.proposed.sql', isFile: () => true },
      { name: 'README.md', isFile: () => true },
      { name: 'notes.txt', isFile: () => true },
    ] as unknown as ReturnType<typeof readdirSync>);

    const available = getAvailableMigrations();
    expect(available).toEqual([
      '001_initial.sql',
      '002_password_reset_tokens.sql',
      '013_add_customer_purchases.sql',
    ]);
  });

  it('excludes restore-halden-peaks.proposed.sql from discovery', () => {
    mockReaddirSync.mockReturnValue([
      { name: '001_initial.sql', isFile: () => true },
      { name: 'restore-halden-peaks.proposed.sql', isFile: () => true },
    ] as unknown as ReturnType<typeof readdirSync>);

    const available = getAvailableMigrations();
    expect(available).not.toContain('restore-halden-peaks.proposed.sql');
    expect(available).toEqual(['001_initial.sql']);
  });

  it('MIGRATION_FILE_PATTERN rejects non-numbered files', () => {
    expect(MIGRATION_FILE_PATTERN.test('001_initial.sql')).toBe(true);
    expect(MIGRATION_FILE_PATTERN.test('013_add_customer_purchases.sql')).toBe(true);
    expect(MIGRATION_FILE_PATTERN.test('restore-halden-peaks.proposed.sql')).toBe(false);
    expect(MIGRATION_FILE_PATTERN.test('README.md')).toBe(false);
    expect(MIGRATION_FILE_PATTERN.test('notes.txt')).toBe(false);
  });

  it('runMigrations does not attempt to run the proposed restore file', async () => {
    mockReaddirSync.mockReturnValue([
      { name: '006_product_media.sql', isFile: () => true },
      { name: 'restore-halden-peaks.proposed.sql', isFile: () => true },
    ] as unknown as ReturnType<typeof readdirSync>);

    mockReadFileSync.mockReturnValue(
      'CREATE TABLE IF NOT EXISTS product_media (id UUID PRIMARY KEY);'
    );

    mockQuery.mockResolvedValueOnce(mockQueryResult); // pg_advisory_lock
    mockQuery.mockResolvedValueOnce(mockQueryResult); // ensureMigrationTable
    mockQuery.mockResolvedValueOnce({ rows: [] }); // getAppliedMigrations
    mockQuery.mockResolvedValueOnce(mockQueryResult); // migration 006 SQL
    mockQuery.mockResolvedValueOnce(mockQueryResult); // INSERT INTO schema_migrations

    await runMigrations();

    // Verify readFileSync was only called for the numbered migration (exactly once)
    expect(mockReadFileSync).toHaveBeenCalledTimes(1);
    expect(mockReadFileSync).toHaveBeenCalledWith(
      expect.stringContaining('006_product_media.sql'),
      'utf8'
    );
    expect(mockReadFileSync).not.toHaveBeenCalledWith(
      expect.stringContaining('restore-halden-peaks.proposed.sql'),
      'utf8'
    );
  });
});
