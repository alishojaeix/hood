import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryResult } from 'pg';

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
  beforeEach(() => {
    mockQuery.mockClear();
    mockQuery.mockResolvedValue(mockQueryResult);
    mockGetClient.mockResolvedValue({
      query: mockQuery,
      release: vi.fn(),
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
});
