import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryResult } from 'pg';

const { configState } = vi.hoisted(() => ({
  configState: {
    databaseUrl: 'postgresql://test:test@localhost:5432/test',
  },
}));

vi.mock('../../server/config/index', () => ({
  config: {
    get databaseUrl() {
      return configState.databaseUrl;
    },
    nodeEnv: 'test',
    sessionSecret: 'test-secret',
  },
}));

// Mock without factory referencing outer variables
vi.mock('../../server/utils/db', () => ({
  query: vi.fn(),
  getClient: vi.fn(),
  closePool: vi.fn(),
  pool: {
    totalCount: 0,
    idleCount: 0,
    waitingCount: 0,
    end: vi.fn(),
  },
}));

import { query, getClient } from '../../server/utils/db';
import {
  runMigrations,
  getMigrationStatus,
  isMigrationApplied,
  getMigrationSummary,
  getUnsafePoolingReason,
  MIGRATION_LOCK_KEY,
} from '../../server/utils/migrationRunner';

const mockQuery = query as any;
const mockGetClient = getClient as any;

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
    configState.databaseUrl = 'postgresql://test:test@localhost:5432/test';
    mockQuery.mockReset();
    mockQuery.mockResolvedValue(mockQueryResult);
    releaseMock = vi.fn();
    mockGetClient.mockReset();
    mockGetClient.mockResolvedValue({
      query: mockQuery,
      release: releaseMock,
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

    expect(mockGetClient).toHaveBeenCalledTimes(1);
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
    configState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:6543/postgres';

    await expect(runMigrations()).rejects.toThrow(/Refusing to run migrations/);

    expect(mockGetClient).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('detects transaction pooler targets and allows session/direct targets', () => {
    configState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
    expect(getUnsafePoolingReason()).toMatch(/transaction-mode pooler/);

    configState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:5432/postgres';
    expect(getUnsafePoolingReason()).toBeNull();

    configState.databaseUrl = 'postgresql://postgres:pw@127.0.0.1:5432/hood';
    expect(getUnsafePoolingReason()).toBeNull();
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
    configState.databaseUrl =
      'postgresql://postgres.abc:secret@aws-0-us-west-2.pooler.supabase.com:6543/postgres';
    mockQuery.mockResolvedValue({ rows: [] });

    await getMigrationStatus();

    expect(mockQuery).not.toHaveBeenCalledWith(
      'SELECT pg_advisory_lock($1)',
      [MIGRATION_LOCK_KEY]
    );
  });
});
