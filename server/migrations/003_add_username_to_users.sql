-- Migration 003: Add username column for admin authentication
-- HOOD - Username-based admin login (independent from customer email login)
-- Also: make email nullable for owner who authenticates via username only;
-- add partial unique index to enforce exactly one super_admin account.

-- Add username column (NULL for customer accounts; unique, non-null for admin)
ALTER TABLE users ADD COLUMN username VARCHAR(255) UNIQUE;

COMMENT ON COLUMN users.username IS 'Username for admin authentication; NULL for customer accounts.';

-- Make email nullable so the single owner account can exist without an email address.
-- Customer accounts will still have email set; only the admin may have NULL.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

-- Partial unique index: enforce at most one super_admin account.
-- All other roles (editor/customer, administrator, support) are unrestricted in count.
CREATE UNIQUE INDEX super_admin_unique_idx ON users (role) WHERE role = 'super_admin';

COMMENT ON INDEX super_admin_unique_idx IS 'Ensures only one super_admin account can exist.';