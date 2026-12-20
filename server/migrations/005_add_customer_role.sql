-- Migration 005: Add customer role to users role constraint
-- HOOD - Public registration creates role='customer' accounts.
--
-- The original inline CHECK constraint from 001 only allowed staff roles, so
-- public registration failed at the database layer. This additive migration
-- broadens the allowed values to include 'customer' and makes the default
-- least-privileged. The unique partial index super_admin_unique_idx (from 003)
-- continues to enforce at most one super_admin account.

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('super_admin', 'customer', 'administrator', 'editor', 'support'));

ALTER TABLE users ALTER COLUMN role SET DEFAULT 'customer';

COMMENT ON CONSTRAINT users_role_check ON users IS
  'Allowed account roles; public registration uses customer and at most one super_admin may exist via super_admin_unique_idx.';
