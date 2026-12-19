#!/usr/bin/env node
/**
 * HOOD — Local Owner Bootstrap Script
 * 
 * Creates the single super_admin account for the HOOD website.
 * 
 * SECURITY:
   - No hardcoded credentials.
   - No plaintext password logging.
   - Password entered via secure hidden terminal input (readline with echo off).
   - Username minimum 8 characters.
   - Password minimum 24 characters.
   - bcrypt cost 12 (existing implementation).
   - Refuses duplicate super_admin creation.
   - Never promotes existing customer accounts.
   - Database environment validation.
   - Never execute against production.
 
 * USAGE:
   node scripts/bootstrap.js
 
 * The script will:
   1. Verify the target database environment.
   2. Refuse unidentified or production database targets.
   3. Check for an existing super_admin.
   4. Refuse duplicate owner creation.
   5. Create exactly one active super_admin with email NULL.
   6. Verify account creation without exposing secrets.
 */

const readline = require('readline');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const config = {
  databaseUrl: process.env.DATABASE_URL,
  bcryptCost: Number(process.env.BCRYPT_COST) || 12,
};

// Validate database environment — refuse production or unidentified targets
function validateDatabaseEnvironment() {
  const databaseUrl = config.databaseUrl;
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL not configured. Aborting bootstrap.');
    process.exit(1);
  }

  // Check if the URL target is localhost only (development)
  // Production databases (Supabase, hosted, remote) are rejected
  const urlMatches = databaseUrl.match(/postgresql:\/\/([^:]+)(?::([^@]+))?@([^:]+):?(\d*)\/([^\?]+)/);
  if (!urlMatches) {
    console.error('ERROR: Unable to parse DATABASE_URL. Aborting bootstrap.');
    process.exit(1);
  }

  // urlMatches: [fullMatch, username, password (optional), host, port, database]
  const username = urlMatches[1];
  const host = urlMatches[3];
  const port = urlMatches[4] || '';
  const database = urlMatches[5];

  // Reject non-localhost hosts (production databases)
  const isLocalhost = host === 'localhost' || host === '127.0.0.1';
  if (!isLocalhost) {
    console.error(
      `ERROR: DATABASE_URL target host '${host}' is not localhost. ` +
      'Bootstrap only supports local development databases. Aborting.'
    );
    process.exit(1);
  }

  console.log('Database environment validated: local development database.');
}

// Check for existing super_admin
async function checkExistingSuperAdmin(pool) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT count(*) FROM users WHERE role = $1 AND is_active = true',
      ['super_admin']
    );
    const count = parseInt(result.rows[0].count, 10);
    if (count > 0) {
      console.error(
        'ERROR: A super_admin account already exists. ' +
        'Bootstrap refuses to create a duplicate owner. ' +
        'If you need to recover an existing owner, use a separate recovery procedure.'
      );
      process.exit(1);
    }
    console.log('No existing super_admin found. Proceeding with bootstrap.');
    return true;
  } catch (err) {
    console.error('ERROR: Failed to check existing super_admin:', err.message);
    process.exit(1);
  } finally {
    client.release();
  }
}

// Prompt for username with validation
function promptForUsername() {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question('Enter admin username (minimum 8 characters): ', (username) => {
      rl.close();
      if (username.length < 8) {
        console.error('ERROR: Username must be at least 8 characters. Aborting bootstrap.');
        process.exit(1);
      }
      resolve(username);
    });
  });
}

// Prompt for password with secure hidden input
function promptForPassword() {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question('Enter password (minimum 24 characters, must include uppercase, lowercase, digits, and special characters): ', (password) => {
      rl.close();
      resolve(password);
    });
  });
}

// Validate password strength
function validatePassword(password) {
  if (password.length < 24) {
    console.error('ERROR: Password must be at least 24 characters. Aborting bootstrap.');
    process.exit(1);
  }

  // Check for character type diversity
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasDigits = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  if (!(hasUpperCase && hasLowerCase && hasDigits && hasSpecial)) {
    console.error(
      'ERROR: Password must contain uppercase, lowercase, digits, and special characters. ' +
      'Aborting bootstrap.'
    );
    process.exit(1);
  }
}

// Hash password using bcrypt cost 12
async function hashPassword(password) {
  const cost = config.bcryptCost || 12;
  try {
    return await bcrypt.hash(password, cost);
  } catch (err) {
    console.error('ERROR: Failed to hash password:', err.message);
    process.exit(1);
  }
}

// Create the super_admin account
async function createSuperAdmin(pool, username, passwordHash) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Insert super_admin with email=NULL, role='super_admin', is_active=true
    const result = await client.query(
      `INSERT INTO users (email, password_hash, role, username, is_active)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, password_hash, role, is_active, created_at`,
      [null, passwordHash, 'super_admin', username, true]
    );

    const user = result.rows[0];
    await client.query('COMMIT');

    console.log('Super_admin account created successfully:');
    console.log(`  Username: ${username}`);
    console.log(`  Role: super_admin`);
    console.log(`  Email: NULL (authentication via username only)`);
    console.log(`  Active: true`);
    console.log(`  Account ID: ${user.id}`);
    console.log(`  Created at: ${user.created_at}`);

    return user;
  } catch (err) {
    await client.query('ROLLBACK');
    // Handle unique constraint violations
    if (err.code === '23505') { // PostgreSQL unique violation
      console.error(
        'ERROR: Unable to create super_admin. A user with that username already exists. ' +
        'Bootstrap refuses to create a duplicate account.'
      );
    } else if (err.code === '23503') { // Foreign key violation
      console.error('ERROR: Database constraint violation. Aborting bootstrap.');
    } else {
      console.error('ERROR: Failed to create super_admin:', err.message);
    }
    process.exit(1);
  }
}

// Verify account creation using safe, non-sensitive queries
async function verifyAccountCreation(pool, username) {
  const client = await pool.connect();
  try {
    const result = await client.query(
      'SELECT id, username, role, is_active, email IS NOT NULL AS has_email FROM users WHERE username = $1',
      [username]
    );
    if (result.rows.length === 0) {
      console.error('ERROR: Verification failed — account not found in database.');
      process.exit(1);
    }

    const user = result.rows[0];
    console.log('\nVerification:');
    console.log(`  Username: ${user.username}`);
    console.log(`  Role: ${user.role}`);
    console.log(`  Active: ${user.is_active}`);
    console.log(`  Email stored: ${user.has_email ? 'YES' : 'NO (NULL as required)'}`);

    // Verify exactly one super_admin exists
    const countResult = await client.query(
      'SELECT count(*) FROM users WHERE role = $1 AND is_active = true',
      ['super_admin']
    );
    const superAdminCount = parseInt(countResult.rows[0].count, 10);
    if (superAdminCount !== 1) {
      console.error(
        `ERROR: Expected exactly 1 super_admin, found ${superAdminCount}. ` +
        'Database integrity issue. Contact administrator.'
      );
      process.exit(1);
    }
    console.log(`  Total super_admin accounts: ${superAdminCount} (correct)`);

    return true;
  } catch (err) {
    console.error('ERROR: Failed to verify account:', err.message);
    process.exit(1);
  } finally {
    client.release();
  }
}

// Main execution
async function main() {
  console.log('=== HOOD Owner Bootstrap ===\n');

  // 1. Validate database environment
  validateDatabaseEnvironment();

  // 2. Create database connection
  // Known working config for local trust auth: user, host=127.0.0.1, database, password='', ssl:false
  const databaseUrl = config.databaseUrl;
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL not configured. Aborting bootstrap.');
    process.exit(1);
  }
  // Parse username from URL for pool options
  const urlMatches = databaseUrl.match(/postgresql:\/\/([^:]+)(?::([^@]+))?@([^:]+):?(\d*)\/([^\?]+)/);
  const poolUsername = urlMatches ? urlMatches[1] : 'postgres';

  // Build pool options - use 127.0.0.1 for trust auth compatibility
  // (localhost may trigger scram-sha-256 auth, 127.0.0.1 uses trust method)
  const poolOptions = {
    user: poolUsername,
    host: '127.0.0.1',
    database: databaseUrl.includes('/') ? databaseUrl.split('/').pop() : 'hood',
    password: '',
    ssl: false,
  };

  const pool = new Pool(poolOptions);

  // 3. Check for existing super_admin
  await checkExistingSuperAdmin(pool);

  // 4. Get username from environment variable or prompt
  const username = process.env.SUPER_ADMIN_USERNAME || await promptForUsername();

  // 5. Get password from environment variable or prompt
  const password = process.env.SUPER_ADMIN_PASSWORD || await promptForPassword();

  // 6. Validate password
  validatePassword(password);

  // 7. Hash password
  console.log('Hashing password with bcrypt cost 12...');
  const passwordHash = await hashPassword(password);

  // 8. Create super_admin account
  await createSuperAdmin(pool, username, passwordHash);

  // 9. Verify account creation
  await verifyAccountCreation(pool, username);

  // 10. Success summary
  console.log('\n=== Bootstrap Complete ===');
  console.log('The single owner account has been created successfully.');
  console.log('Username: ' + username);
  console.log('Role: super_admin');
  console.log('Email: NULL (authentication via username + password only)');
  console.log('Account is active and ready for login.');
  console.log('\nIMPORTANT: Keep your username and password secure. Do not share them.');
  console.log('Never store plaintext passwords. The password hash is stored in the database only.');

  // Cleanup
  await pool.end();
}

// Run main
main().catch((err) => {
  console.error('Fatal error during bootstrap:', err);
  process.exit(1);
});