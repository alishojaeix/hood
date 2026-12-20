#!/usr/bin/env node
/**
 * scripts/reset-super-admin-password-production.cjs
 *
 * OWNER-RUN production password reset for the single HOOD super_admin account.
 *
 * SECURITY REQUIREMENTS:
 *  - Runs against the DATABASE_URL configured for production (Supabase).
 *  - Requires an interactive terminal; password input is read from stdin
 *    without echo and is never logged, printed, or stored in shell history.
 *  - Requires exactly one active super_admin, username 'adminuser123'.
 *  - Never creates an account and never touches customer accounts or roles.
 *  - Updates password_hash and increments session_version in one transaction,
 *    revoking every existing session.
 *  - Uses bcrypt cost 12 (matching the existing local reset tool).
 *  - Refuses to run against a localhost database (use admin:password-reset).
 *
 * USAGE:
 *   npm run admin:password-reset:production
 */

const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const dotenv = require('dotenv');

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;
const BCRYPT_COST = Number(process.env.BCRYPT_COST) || 12;
const TARGET_USERNAME = 'adminuser123';
const TARGET_ROLE = 'super_admin';

function fail(message) {
  console.error('ERROR: ' + message);
  process.exit(1);
}

function parseUrl(url) {
  try {
    const u = new URL(url);
    return {
      host: u.hostname,
      port: Number(u.port) || 5432,
      database: u.pathname.replace(/^\//, ''),
    };
  } catch {
    return null;
  }
}

function isLocalHost(host) {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

if (!DATABASE_URL) fail('DATABASE_URL is not set. Aborting.');

const parsed = parseUrl(DATABASE_URL);
if (!parsed) fail('DATABASE_URL is not a valid postgres URL. Aborting.');
if (isLocalHost(parsed.host)) {
  fail(
    'DATABASE_URL points to localhost. This tool is for the hosted production ' +
      'database. Use `npm run admin:password-reset` for local development.'
  );
}

// Reads a line from stdin without echoing it to the terminal.
// A muted output stream suppresses the echo that readline would otherwise
// write, so the password never appears on screen or in scrollback.
function promptHidden(question) {
  return new Promise((resolve, reject) => {
    process.stdout.write(question);
    const rl = require('readline').createInterface({
      input: process.stdin,
      output: new (require('stream').Writable)({
        write(_chunk, _enc, cb) {
          cb();
        },
      }),
      terminal: false,
    });
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl.on('error', reject);
  });
}

function validatePassword(password) {
  if (password.length < 24) fail('Password must be at least 24 characters.');
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);
  if (!(hasUpper && hasLower && hasDigit && hasSpecial)) {
    fail('Password must contain uppercase, lowercase, digits, and special characters.');
  }
}

async function main() {
  console.log('=== HOOD Production Super Admin Password Reset ===\n');
  console.log('Target database host: ' + parsed.host + ':' + parsed.port + ' / ' + parsed.database);
  console.log('Target account: ' + TARGET_USERNAME + ' (role: ' + TARGET_ROLE + ')\n');

  if (!process.stdin.isTTY) {
    fail('This script requires an interactive terminal for hidden password input.');
  }

  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000,
  });

  try {
    await pool.query('SELECT 1');

    const adminCount = await pool.query(
      'SELECT count(*)::int AS c FROM users WHERE role = $1 AND is_active = true',
      [TARGET_ROLE]
    );
    if (adminCount.rows[0].c !== 1) {
      fail(
        'Expected exactly 1 active super_admin account, found ' +
          adminCount.rows[0].c +
          '. Cannot proceed.'
      );
    }

    const userResult = await pool.query(
      'SELECT id, username, role, is_active FROM users WHERE username = $1 AND role = $2',
      [TARGET_USERNAME, TARGET_ROLE]
    );
    if (userResult.rows.length !== 1) {
      fail("No unique active super_admin account with username '" + TARGET_USERNAME + "'.");
    }
    const target = userResult.rows[0];
    console.log(
      'Target account verified: ' +
        target.username +
        ' (role: ' +
        target.role +
        ', active: ' +
        target.is_active +
        ')'
    );

    const newPassword = await promptHidden('Enter new password (hidden): ');
    const confirmPassword = await promptHidden('Confirm new password (hidden): ');
    if (newPassword !== confirmPassword) fail('Passwords do not match. Aborting.');
    validatePassword(newPassword);

    console.log('Hashing password with bcrypt cost ' + BCRYPT_COST + '...');
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'UPDATE users SET password_hash = $2, session_version = session_version + 1 WHERE id = $1',
        [target.id, passwordHash]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    console.log('\n=== Password Reset Complete ===');
    console.log('Username: ' + TARGET_USERNAME);
    console.log('Session version incremented - all existing sessions are revoked.');
    console.log('Log in at the production /login page with the new password.');
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Fatal error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
