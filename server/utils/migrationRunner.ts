import { readFileSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { query, getClient } from './db';

const currentDir = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(currentDir, '..', 'migrations');

/**
 * Advisory lock key for migration serialization.
 * Derived from the string "hood_migration_lock" to a consistent 32-bit integer.
 * Using pg_advisory_lock (session-level) ensures that only one process can
 * run migrations at a time across multiple database transactions.
 */
export const MIGRATION_LOCK_KEY = 0x484f4f44; // "HOOD" prefix

export interface MigrationRecord {
  version: string;
  applied_at: string;
}

export interface MigrationStatus {
  version: string;
  applied: boolean;
  applied_at: string | null;
}

/**
 * Ensures the schema_migrations table exists for tracking applied migrations.
 * Must be called within a locked client session.
 */
async function ensureMigrationTable(client: any): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * Returns the list of already-applied migration versions.
 * Must be called within a locked client session.
 */
async function getAppliedMigrations(client: any): Promise<string[]> {
  await ensureMigrationTable(client);
  const result = await client.query('SELECT version FROM schema_migrations ORDER BY version');
  return result.rows.map((row: { version: string }) => row.version);
}

/**
 * Returns the list of available migration files sorted by name.
 */
function getAvailableMigrations(): string[] {
  const dir = MIGRATIONS_DIR;
  const entries = readdirSync(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort();
}

/**
 * Returns the migration status for all available migrations.
 * Acquires a shared advisory lock to prevent concurrent migration runs
 * while reading status.
 */
export async function getMigrationStatus(): Promise<MigrationStatus[]> {
  const client = await getClient();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      const applied = await getAppliedMigrations(client);
      const available = getAvailableMigrations();

      return available.map((version) => ({
        version,
        applied: applied.includes(version),
        applied_at: applied.includes(version) ? new Date().toISOString() : null,
      }));
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

/**
 * Runs a single migration file within a transaction on a locked client.
 * Must be called within a locked client session.
 */
async function runMigrationFile(client: any, version: string, sql: string): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, CURRENT_TIMESTAMP)',
      [version]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/**
 * Runs all pending migrations in order.
 * Acquires an exclusive advisory lock to prevent concurrent migration execution.
 * Failed migrations release the lock via the finally block.
 * Returns the list of migrations that were applied.
 */
export async function runMigrations(): Promise<string[]> {
  const client = await getClient();
  try {
    // Acquire exclusive advisory lock (session-level, spans all migrations)
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      await ensureMigrationTable(client);
      const applied = await getAppliedMigrations(client);
      const available = getAvailableMigrations();

      const pending = available.filter((v) => !applied.includes(v));

      if (pending.length === 0) {
        return [];
      }

      const appliedVersions: string[] = [];

      for (const version of pending) {
        const sql = readFileSync(join(MIGRATIONS_DIR, version), 'utf8');
        await runMigrationFile(client, version, sql);
        appliedVersions.push(version);
        // eslint-disable-next-line no-console
        console.log(`Migration applied: ${version}`);
      }

      return appliedVersions;
    } finally {
      // Release advisory lock — always released even on failure
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}

/**
 * Checks whether a specific migration has already been applied.
 * Acquires a shared advisory lock for consistent reads.
 */
export async function isMigrationApplied(version: string): Promise<boolean> {
  const client = await getClient();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      await ensureMigrationTable(client);
      const applied = await getAppliedMigrations(client);
      return applied.includes(version);
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
}
