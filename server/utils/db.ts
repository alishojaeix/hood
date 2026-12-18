import { Pool, PoolClient, QueryResult } from 'pg';
import { config } from '../config';

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.nodeEnv === 'production' ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  application_name: 'hood-backend',
});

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
    // eslint-disable-next-line no-console
    console.error('Database query error:', error);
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
