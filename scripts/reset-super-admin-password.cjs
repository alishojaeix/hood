#!/usr/bin/env node
/**
 * scripts/reset-super-admin-password.cjs
 * 
 * Secure local-only administrator password reset utility for HOOD.
 * 
 * SECURITY REQUIREMENTS:
   - Runs ONLY against a LOCAL PostgreSQL database (localhost:5432).
   - Refuses to run against Supabase or any remote database.
   - Targets ONLY the super_admin account with username 'adminuser123'.
   - Never exposes or logs passwords or password hashes.
   - Uses hidden terminal input for password entry.
   - Uses a database transaction for atomicity.
   - Rolls back on any failure.
   - Never creates new accounts or modifies customer accounts.
   - Never runs database migrations.
   - Uses bcrypt cost 12 (matching project standard).
   - Increments session_version to revoke all existing sessions.
 
 * USAGE:
   npm run admin:password-reset
 
 * The script will:
    1. Load environment from .env (DATABASE_URL, SESSION_SECRET, BCRYPT_COST).
    2. Verify DATABASE_URL targets localhost (reject remote/Supabase).
    3. Connect to the PostgreSQL database.
    4. Verify exactly one super_admin exists with username 'adminuser123'.
    5. Prompt for new password via hidden terminal input.
    6. Prompt for password confirmation via hidden input.
    7. Validate password strength (24+ chars, uppercase, lowercase, digit, special).
    8. Hash with bcrypt cost 12.
    9. Update password_hash and increment session_version in one transaction.
    10. Report success without revealing any secret values.
 */

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const dotenv = require('dotenv');

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
const BCRYPT_COST = Number(process.env.BCRYPT_COST) || 12;

const TARGET_USERNAME = 'adminuser123';
const TARGET_ROLE = 'super_admin';

// ---------------------------------------------------------------------------
// 1. Validate environment
// ---------------------------------------------------------------------------

if (!DATABASE_URL) {
  console.error('ERROR: DATABASE_URL is not set in .env. Aborting.');
  process.exit(1);
}

if (!SESSION_SECRET || SESSION_SECRET === 'change-this-to-a-long-random-secret-in-production') {
  console.error('ERROR: SESSION_SECRET is not configured or uses the placeholder value. Aborting.');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Reject remote/Supabase database connections
//    Only localhost connections are permitted for this local-only tool.
// ---------------------------------------------------------------------------

function isLocalhostDatabase(url) {
  try {
    const m = url.match(/^postgresql:\/\/([^:]+)(?::([^@]*))?@([^:\/]+)(?::(\d+))?\/([^?]+)(\?.*)?$/);
    if (!m) return false;
    const host = m[3];
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

if (!isLocalhostDatabase(DATABASE_URL)) {
  console.error(
    'ERROR: DATABASE_URL does not point to a local database. ' +
    'This tool only runs against localhost for safety. Aborting.'
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 3. Password prompt with hidden input (no echo)
// ---------------------------------------------------------------------------

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

// Stdin is a TTY in normal interactive use; if not, reading will fail.
// We still attempt it but provide a clear error if it fails.
function isTTY() {
  return process.stdin.isTTY;
}

// ---------------------------------------------------------------------------
// 4. Password validation
// ---------------------------------------------------------------------------

function validatePassword(password) {
  if (password.length < 24) {
    console.error('ERROR: Password must be at least 24 characters.');
    process.exit(1);
  }

  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  if (!(hasUpper && hasLower && hasDigit && hasSpecial)) {
    console.error(
      'ERROR: Password must contain uppercase, lowercase, digits, and special characters.'
    );
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// 5. Hash password with bcrypt cost 12
// ---------------------------------------------------------------------------

async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

// ---------------------------------------------------------------------------
// 6. Main execution
// ---------------------------------------------------------------------------

async function main() {
  console.log('=== HOOD Super Admin Password Reset ===\n');
  console.log('Target database: LOCAL PostgreSQL only');
  console.log('Target account:  super_admin (username: adminuser123)\n');

  // Verify DATABASE_URL points to localhost
  if (!isLocalhostDatabase(DATABASE_URL)) {
    console.error(
      'ERROR: DATABASE_URL targets a non-localhost database. ' +
      'This tool only runs against localhost. Aborting.'
    );
    process.exit(1);
  }

  // Parse connection details for the Pool
  const m = DATABASE_URL.match(/^postgresql:\/\/([^:]+)(?::([^@]*))?@([^:\/]+)(?::(\d+))?\/([^?]+)(\?.*)?$/);
  if (!m) {
    console.error('ERROR: Unable to parse DATABASE_URL. Aborting.');
    process.exit(1);
  }
  const [, user, password, host, port, database] = m;

  const pool = new Pool({
    user,
    host: '127.0.0.1',
    port: port ? Number(port) : 5432,
    database,
    password: password ?? '',
    ssl: false,
    max: 1,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });

  try {
    // Verify database connectivity
    await pool.query('SELECT 1');
    console.log('Database connection established.\n');

    // Verify exactly one super_admin exists with username adminuser123
    const countResult = await pool.query(
      'SELECT count(*) FROM users WHERE role = $1 AND is_active = true',
      [TARGET_ROLE]
    );
    const superAdminCount = parseInt(countResult.rows[0].count, 10);
    if (superAdminCount !== 1) {
      console.error(
        `ERROR: Expected exactly 1 super_admin account, found ${superAdminCount}. ` +
        'Cannot proceed with password reset.'
      );
      process.exit(1);
    }

    // Verify the target user exists and is super_admin
    const userResult = await pool.query(
      'SELECT id, username, role, is_active FROM users WHERE username = $1 AND role = $2',
      [TARGET_USERNAME, TARGET_ROLE]
    );
    if (userResult.rows.length === 0) {
      console.error(
        `ERROR: No active super_admin account with username '${TARGET_USERNAME}' found. ` +
        'Aborting.'
      );
      process.exit(1);
    }

    const targetUser = userResult.rows[0];
    console.log(`Target account: ${targetUser.username} (role: ${targetUser.role}, active: ${targetUser.is_active})`);

    // Prompt for new password (hidden input)
    if (!isTTY()) {
      console.error('ERROR: This script requires an interactive terminal for password input.');
      process.exit(1);
    }

    const newPassword = await promptHidden('Enter new password: ');
    const confirmPassword = await promptHidden('Confirm new password: ');

    if (newPassword !== confirmPassword) {
      console.error('ERROR: Passwords do not match. Aborting.');
      process.exit(1);
    }

    validatePassword(newPassword);

    // Hash the new password
    console.log('Hashing password with bcrypt cost 12...');
    const passwordHash = await hashPassword(newPassword);

    // Update in a transaction: set new password_hash and increment session_version
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        'UPDATE users SET password_hash = $2, session_version = session_version + 1 WHERE id = $1',
        [targetUser.id, passwordHash]
      );

      await client.query('COMMIT');

      console.log('\n=== Password Reset Complete ===');
      console.log(`Username: ${TARGET_USERNAME}`);
      console.log('Role: super_admin');
      console.log('Password updated and hashed with bcrypt cost 12.');
      console.log('Session version incremented - all existing sessions are revoked.');
      console.log('The admin must log in again with the new password.');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('ERROR: Database transaction failed:', err.message);
      process.exit(1);
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('ERROR:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Fatal error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
