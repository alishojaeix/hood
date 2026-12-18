import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { query, getClient } from './db';

const MIGRATIONS_DIR = join(__dirname, 'migrations');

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
 */
async function ensureMigrationTable(): Promise<void> {
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * Returns the list of already-applied migration versions.
 */
async function getAppliedMigrations(): Promise<string[]> {
  await ensureMigrationTable();
  const result = await query('SELECT version FROM schema_migrations ORDER BY version');
  return result.rows.map((row) => row.version);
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
 */
export async function getMigrationStatus(): Promise<MigrationStatus[]> {
  const applied = await getAppliedMigrations();
  const available = getAvailableMigrations();

  return available.map((version) => ({
    version,
    applied: applied.includes(version),
    applied_at: applied.includes(version) ? new Date().toISOString() : null,
  }));
}

/**
 * Runs a single migration file within a transaction.
 */
async function runMigrationFile(version: string, sql: string): Promise<void> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query(
      'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, CURRENT_TIMESTAMP)',
      [version]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Runs all pending migrations in order.
 * Returns the list of migrations that were applied.
 */
export async function runMigrations(): Promise<string[]> {
  await ensureMigrationTable();
  const applied = await getAppliedMigrations();
  const available = getAvailableMigrations();

  const pending = available.filter((v) => !applied.includes(v));

  if (pending.length === 0) {
    return [];
  }

  const appliedVersions: string[] = [];

  for (const version of pending) {
    const sql = readFileSync(join(MIGRATIONS_DIR, version), 'utf8');
    await runMigrationFile(version, sql);
    appliedVersions.push(version);
    // eslint-disable-next-line no-console
    console.log(`Migration applied: ${version}`);
  }

  return appliedVersions;
}

/**
 * Checks whether a specific migration has already been applied.
 */
export async function isMigrationApplied(version: string): Promise<boolean> {
  const applied = await getAppliedMigrations();
  return applied.includes(version);
}
