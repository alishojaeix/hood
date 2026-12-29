import { Pool, PoolClient, QueryResult } from 'pg';
import { config } from '../config/index.js';

const databaseUrl = config.databaseUrl || '';
const sslDisabled = /[?&]sslmode=disable/i.test(databaseUrl);
const sslRequired =
  /[?&]sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl) ||
  /supabase\.(co|com)|pooler\.supabase/i.test(databaseUrl);
const useSsl =
  !sslDisabled && (sslRequired || config.nodeEnv === 'production' || Boolean(process.env.VERCEL));
const isServerlessRuntime = Boolean(process.env.VERCEL);
const poolMax =
  Number(process.env.DB_POOL_MAX) || (isServerlessRuntime ? 1 : 5);

function buildPoolConfig() {
  // For local localhost connections, prefer explicit options.
  // This avoids SCRAM password-string issues on local trust-auth setups.
  const match = databaseUrl.match(/^postgresql:\/\/([^:]+)(?::([^@]*))?@([^:\/]+)(?::(\d+))?\/([^?]+)(\?.*)?$/);
  if (match) {
    const [, user, password, host, port, database] = match;
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    if (isLocalhost) {
      return {
        user,
        host: '127.0.0.1',
        port: port ? Number(port) : 5432,
        database,
        password: password ?? '',
        ssl: false as const,
        max: poolMax,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        application_name: 'hood-backend',
      };
    }
  }

  return {
    connectionString: config.databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: poolMax,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    application_name: 'hood-backend',
  };
}

export const pool = new Pool(buildPoolConfig() as any);

/**
 * Creates a standalone connection pool from a raw DATABASE_URL string, without
 * depending on the full application configuration. Used by the migration runner
 * so that migration status inspection and execution do not require SESSION_SECRET
 * or other application-level secrets.
 *
 * The returned pool is independent of the shared `pool` used by the application.
 * Callers are responsible for ending it when migration work completes.
 */
export function createPoolFromUrl(databaseUrl: string): Pool {
  const sslDisabled = /[?&]sslmode=disable/i.test(databaseUrl);
  const sslRequired =
    /[?&]sslmode=(require|verify-ca|verify-full)/i.test(databaseUrl) ||
    /supabase\.(co|com)|pooler\.supabase/i.test(databaseUrl);
  const useSsl = !sslDisabled && sslRequired;

  // For local localhost connections, prefer explicit options.
  // This avoids SCRAM password-string issues on local trust-auth setups.
  const match = databaseUrl.match(/^postgresql:\/\/([^:]+)(?::([^@]*))?@([^:\/]+)(?::(\d+))?\/([^?]+)(\?.*)?$/);
  if (match) {
    const [, user, password, host, port, database] = match;
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';
    if (isLocalhost) {
      return new Pool({
        user,
        host: '127.0.0.1',
        port: port ? Number(port) : 5432,
        database,
        password: password ?? '',
        ssl: false as const,
        max: 5,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
        application_name: 'hood-migration-runner',
      });
    }
  }

  return new Pool({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    application_name: 'hood-migration-runner',
  });
}

pool.on('connect', () => {
  // eslint-disable-next-line no-console
  console.log('Database client connected');
});

pool.on('error', (err) => {
  // eslint-disable-next-line no-console
  console.error('Unexpected database pool error', err);
});

export async function query(text: string, params?: unknown[]): Promise<QueryResult> {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    if (config.nodeEnv === 'development' && duration > 1000) {
      // eslint-disable-next-line no-console
      console.log(`Slow query (${duration}ms): ${text.substring(0, 200)}`);
    }
    return result;
  } catch (error) {
    // Redact raw DB errors in logs — never print credentials or full URLs.
    const safeMessage =
      error instanceof Error ? error.message.replace(/postgresql:\/\/[^@]+@/, 'postgresql://***@') : String(error);
    // eslint-disable-next-line no-console
    console.error('Database query error:', safeMessage);
    throw error;
  }
}

export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

export async function transaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}

/**
 * Returns non-sensitive pool statistics for health-check and monitoring.
 * Does not expose connection strings, credentials, or secrets.
 */
export function getPoolInfo(): {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
} {
  return {
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  };
}
