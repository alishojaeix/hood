import dotenv from 'dotenv';
dotenv.config();

export const migrationConfig = {
  databaseUrl: process.env.DATABASE_URL ?? '',
};

export function validateMigrationEnv(): { valid: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL');
  return { valid: missing.length === 0, missing };
}

export function isLocalhostDatabaseUrl(url: string): boolean {
  try {
    const match = url.match(/^postgresql:\/\/[^:@]+(?::[^@]*)?@([^:\/]+)(?::\d+)?\/[^?]+(\?.*)?$/);
    if (!match) return false;
    const host = match[1];
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}
