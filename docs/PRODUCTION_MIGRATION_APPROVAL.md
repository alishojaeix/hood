# HOOD — Production Migration Approval

## Migration: 005_add_customer_role.sql

### Exact SQL

```sql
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
```

### File Path

`C:\Users\lenovo\Desktop\hood\server/migrations/005_add_customer_role.sql`

### Existing Schema Impact

| Element | Before | After |
|---------|--------|-------|
| role CHECK constraint | `super_admin`, `administrator`, `editor`, `support` | `super_admin`, `customer`, `administrator`, `editor`, `support` |
| role DEFAULT | `editor` | `customer` |

No existing data is modified. No tables are dropped or recreated.

### Data Impact

- **None.** Migration 005 only broadens the CHECK constraint and changes the default value for future inserts.
- Existing `super_admin` account (role = `super_admin`) remains valid under the new constraint.
- Existing `administrator`, `editor`, `support` roles remain valid.
- New `customer` registrations will succeed at the database level.

### Dependencies

- Requires migration 001–004 to be applied (they are on both local and Supabase).
- Requires `super_admin_unique_idx` partial index (from migration 003) to remain intact — this index enforces at most one `super_admin` account.

### Rollback Limitations

Migration 005 is **not idempotent**:
- `DROP CONSTRAINT IF EXISTS` is safe to retry.
- `ADD CONSTRAINT` would fail if the constraint already exists with the new definition.
- `ALTER COLUMN ... SET DEFAULT` is idempotent.
- `INSERT INTO schema_migrations` would create a duplicate primary key if run twice.

**Rollback:** If rollback is needed, manually restore the original constraint:
```sql
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('super_admin', 'administrator', 'editor', 'support'));
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'editor';
```
And delete the migration 005 record from `schema_migrations`.

### Verification Queries

```sql
-- Verify migration 005 is applied
SELECT version FROM schema_migrations WHERE version = '005_add_customer_role.sql';

-- Verify role constraint includes customer
SELECT pg_get_constraintdef(oid) FROM pg_constraint
WHERE conname = 'users_role_check';

-- Verify super_admin still valid
SELECT id, username, role, is_active FROM users WHERE role = 'super_admin';
```

### Required Approval

**Owner approval required** before executing migration 005 on Supabase production database.

The migration adds `customer` role support, which is required for public customer registration to function correctly. Without migration 005, customer registration will fail at the database CHECK constraint level.

### Do Not Execute Without Approval

Do not run `npm run db:migrate` on production until the owner has:
1. Reviewed this document
2. Taken a pre-migration backup of Supabase
3. Provided explicit approval
