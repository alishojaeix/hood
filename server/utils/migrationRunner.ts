import { readFileSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/index.js';
import { query, getClient } from './db.js';

const currentDir = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(currentDir, '..', 'migrations');

export const MIGRATION_LOCK_KEY = 123456;

/**
 * Transaction-mode poolers (Supabase port 6543 / PgBouncer `pool_mode=transaction`)
 * do not keep a backend connection pinned between statements. Session-level
 * advisory locks therefore cannot be safely acquired and released across separate
 * statements, and prepared statements are unsupported. Migration execution must
 * run over a direct or session-pooler connection (port 5432).
 *
 * Returns the reason string when the configured target is unsafe for migrations,
 * or null when it is safe.
 */
export function getUnsafePoolingReason(): string | null {
  const url = config.databaseUrl || '';
  if (!url) return 'DATABASE_URL is not configured.';
  try {
    const parsed = new URL(url);
    const isTransactionPooler = parsed.port === '6543';
    if (isTransactionPooler) {
      return (
        'DATABASE_URL points at a transaction-mode pooler (port 6543). ' +
        'Session-level advisory locks and prepared statements are not reliable in that mode. ' +
        'Use the direct connection or the session pooler (port 5432) to run migrations.'
      );
    }
  } catch {
    return 'DATABASE_URL could not be parsed, refusing to run migrations.';
  }
  return null;
}

export interface MigrationRecord {
  version: string;
  applied_at: string;
}

export interface MigrationStatus {
  version: string;
  applied: boolean;
  applied_at: string | null;
}

async function getAppliedMigrations(client: any): Promise<string[]> {
  try {
    const result = await client.query(
      "SELECT version FROM schema_migrations ORDER BY version"
    );
    return result.rows.map((row: { version: string }) => row.version);
  } catch {
    return [];
  }
}

function getAvailableMigrations(): string[] {
  const dir = MIGRATIONS_DIR;
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
      .map((entry) => entry.name)
      .sort();
  } catch {
    // In a bundled serverless runtime the migrations directory may not be
    // present in the function bundle. Reporting an empty set keeps read-only
    // status/health checks working instead of failing the whole request.
    return [];
  }
}

/**
 * Acquires a session-level advisory lock on the supplied client, runs `fn`, then
 * releases the lock on the same client.
 *
 * Guarantees:
 * - The lock is only released when it was actually acquired (acquisition errors
 *   propagate before the release path is entered).
 * - The original work error is preserved even when unlocking also fails.
 * - The same dedicated client is used for acquire, work, and release.
 */
async function withAdvisoryLock<T>(client: any, fn: () => Promise<T>): Promise<T> {
  await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

  let result: T | undefined;
  let workError: unknown;

  try {
    result = await fn();
  } catch (error) {
    workError = error;
  }

  try {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
  } catch (unlockError) {
    if (workError === undefined) {
      // Nothing else failed, so the unlock failure is the real error.
      throw unlockError;
    }
    // Do not mask the original failure with a cleanup failure.
    // eslint-disable-next-line no-console
    console.error(
      'Failed to release migration advisory lock after an error; original error preserved.',
      unlockError instanceof Error ? unlockError.message : String(unlockError)
    );
  }

  if (workError !== undefined) {
    throw workError;
  }

  return result as T;
}

export async function getMigrationStatus(): Promise<MigrationStatus[]> {
  const unsafeReason = getUnsafePoolingReason();
  if (unsafeReason) {
    // Status inspection is read-only, but it must not take a session advisory
    // lock over a transaction-mode pooler. Report the applied set without a lock.
    const applied = await getAppliedMigrations({ query });
    const available = getAvailableMigrations();
    return available.map((version) => ({
      version,
      applied: applied.includes(version),
      applied_at: applied.includes(version) ? new Date().toISOString() : null,
    }));
  }

  const client = await getClient();
  try {
    return await withAdvisoryLock(client, async () => {
      const applied = await getAppliedMigrations(client);
      const available = getAvailableMigrations();

      return available.map((version) => ({
        version,
        applied: applied.includes(version),
        applied_at: applied.includes(version) ? new Date().toISOString() : null,
      }));
    });
  } finally {
    client.release();
  }
}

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

export async function runMigrations(): Promise<string[]> {
  const unsafeReason = getUnsafePoolingReason();
  if (unsafeReason) {
    throw new Error(`Refusing to run migrations: ${unsafeReason}`);
  }

  const client = await getClient();
  try {
    return await withAdvisoryLock(client, async () => {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version VARCHAR(255) PRIMARY KEY,
          applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        )
      `);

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
    });
  } finally {
    client.release();
  }
}

/**
 * Returns a lock-free applied/pending migration summary.
 *
 * Intentionally does NOT acquire an advisory lock: this is a read-only check used
 * by the health endpoint, which may run over a transaction-mode pooler where
 * session-level locks are unsafe.
 */
export async function getMigrationSummary(): Promise<{
  applied: string[];
  pending: string[];
}> {
  const applied = await getAppliedMigrations({ query });
  const available = getAvailableMigrations();
  return {
    applied: available.filter((version) => applied.includes(version)),
    pending: available.filter((version) => !applied.includes(version)),
  };
}

export async function isMigrationApplied(version: string): Promise<boolean> {
  const client = await getClient();
  try {
    return await withAdvisoryLock(client, async () => {
      const applied = await getAppliedMigrations(client);
      return applied.includes(version);
    });
  } finally {
    client.release();
  }
}
