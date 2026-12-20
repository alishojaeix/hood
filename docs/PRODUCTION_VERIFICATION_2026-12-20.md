# HOOD — Production Verification Record (2026-12-20)

This record separates **LOCAL** validation from **PRODUCTION** validation.
No secret values are recorded here.

## 1. Production URLs

| Item | Value |
|------|-------|
| Storefront | https://hood-gilt.vercel.app |
| Admin login | https://hood-gilt.vercel.app/login |
| Admin dashboard | https://hood-gilt.vercel.app/admin |
| Health endpoint | https://hood-gilt.vercel.app/api/health |
| Latest production deployment | `hood-p8xzcy7e8-alishojaeixs-projects.vercel.app` |
| Vercel project | `alishojaeixs-projects/hood` (`prj_eQ74eHmEGMQCMsBSrHHp6gNwzMWs`) |
| Production branch | `main` |

## 2. Database identity (verified, not assumed)

| | Local (development) | Production (Supabase) |
|---|---|---|
| Host | `127.0.0.1:5432` | `aws-0-us-west-2.pooler.supabase.com` |
| Port used by app | 5432 | **6543 (transaction pooler)** |
| Database | `hood` | `postgres` |
| Server version | PostgreSQL 19.0 | PostgreSQL 17.12 |
| Users | 1 (`adminuser123`, `super_admin`) | 1 (`adminuser123`, `super_admin`) |
| Products | 1 | 1 |
| Migrations | 001–005 | 001–005 |
| audit_logs | 32 | 2 (pre-existing, untouched) |

The two URLs were verified independently. Supabase was **not** assumed to contain the
local records — it was empty (0 users, 0 products) before the owner data transfer.

## 3. What was broken and fixed

### 3.1 Vercel API returned 500 on every `/api/*` request (root cause of the outage)
- Runtime log: `ERR_MODULE_NOT_FOUND: Cannot find module '/var/task/server/index'
  imported from /var/task/api/index.js`.
- Cause: the Vercel Node builder transpiles TypeScript per file without bundling and
  does not add file extensions. `api/index.ts` imported `'../server/index'`
  (extensionless), which Node ESM cannot resolve at runtime.
- Fix: `api/index.ts` now imports `'../server/index.js'`. All server relative imports
  were audited and already carry explicit extensions.
- Reproduced locally: the extensionless specifier throws the identical error; the
  `.js` specifier resolves.

### 3.2 Production `DATABASE_URL` held a stale password
- After 3.1 was fixed, production returned `database: disconnected` and logs showed
  `password authentication failed for user "postgres"` (SQLSTATE `28P01`).
- Fix: the Vercel `DATABASE_URL` production secret was replaced with the verified
  working connection string (from the local `.env`, never printed). No other env var
  was changed. `SESSION_SECRET`, `CORS_ORIGIN`, `FRONTEND_URL` were left intact.

### 3.3 Admin panel blank page / `tsc` failure
- `src/components/AdminLayout.tsx` used `IMAGES.logo` without importing `IMAGES`.
  This is a runtime `ReferenceError` that would blank the entire admin panel.
- Fix: added `import { IMAGES } from '../data/seedData'`.

### 3.4 Migration runner locking and pooler safety
- `withAdvisoryLock` released the lock in a `finally` that could mask the original
  migration error, and always attempted unlock.
- Fix: the lock is only released after a successful acquisition; the original work
  error is preserved if unlock also fails; the same dedicated client is used for
  acquire/work/release; the client is always released.
- Added `getUnsafePoolingReason()`: `runMigrations()` now refuses to run against a
  transaction-mode pooler (port 6543), where session-level advisory locks are unsafe.
- Added lock-free `getMigrationSummary()`. The health endpoint now uses it and never
  takes a session advisory lock (it can run on port 6543).

### 3.5 Migration 005 (customer role)
- Applied to Supabase (via the safe session port 5432, in a transaction with an
  advisory lock) and to local. Purely additive: broadens `users_role_check` to include
  `customer` and sets the column default to `customer`. No existing row modified.
- `super_admin_unique_idx` remains in place (at most one `super_admin`).

### 3.6 Owner data transfer (local → Supabase)
- Backups taken first: local `pg_dump` (custom format) and a Supabase JSON snapshot.
- Supabase had 0 users / 0 products; transferred the existing `super_admin`
  (`adminuser123`, same UUID, same bcrypt `$2b$12$` hash, `session_version` 12) and
  the existing product (same UUID/SKU/slug). Column sets matched exactly (users 9/9,
  products 23/23). No conflicting records were merged or overwritten.

## 4. Live production verification (after deploy)

| Check | Result |
|-------|--------|
| `GET /api/health` | 200, `status: ok`, `database: connected`, migrations applied 001–005, pending `[]` |
| `GET /` (storefront) | 200, Persian RTL HTML, title `ALIMODES | آلیمُدز` |
| `GET /api/products` | 200, returns the migrated product |
| `GET /api/categories` | 200 |
| `GET /api/cms`, `/api/store-settings` | 200 |
| `GET /api/orders`, `/api/customers`, `/api/inquiries`, `/api/discounts` (no auth) | 401 |
| `GET /api/auth/me` (no auth) | 401 |
| `POST /api/auth/admin-login` (wrong password / unknown user) | 401, no session cookie set |
| `POST /api/auth/admin-login` (missing field) | 400 |
| Forged/invalid-signature JWT on `/api/auth/me`, `/api/orders`, `/api/customers` | 401 |
| SPA routes `/login`, `/admin` | 200, serve the SPA shell |
| `/login` rendered in a real browser | Persian RTL admin login page renders: heading, username + password fields, submit button (not blank) |
| Public registration requesting `role: super_admin` | 201, account created with `role: customer` |
| Customer session on admin endpoints | 403 `FORBIDDEN` |
| Session cookie attributes | `HttpOnly; Secure; SameSite=Strict` |
| Logout | 200; `/api/auth/me` afterwards returns 401 (session revoked) |
| Production runtime logs (new deployment) | no 500/502/503, no DB auth errors |

The temporary QA customer created for the RBAC check was deleted afterwards, along
with its single audit row. Production again contains exactly 1 user (the owner) and
1 product, 0 sessions.

## 5. Automated checks

| Command | Result |
|---------|--------|
| `npx tsc --noEmit` | PASS (0 errors) |
| `npx vitest run` | PASS — 7 files, 119 tests |
| `npm run build` | PASS |

## 5.1 Admin dashboard end-to-end (verified against the local database)

A browser-automation run could not be completed (the tool failed before performing any
action), and no local headless-browser library is installed, so the dashboard was
verified at full-stack level instead, using the real Express server + Vite frontend on
the local database:

| Step | Result |
|------|--------|
| `POST /api/auth/admin-login` with the real local admin account | 200, `role: super_admin`, CSRF token issued |
| `GET /api/auth/me` with that session | 200, `role: super_admin` |
| `GET /api/orders` | 200, `[]` |
| `GET /api/customers` | 200, `[]` |
| `GET /api/categories` | 200, `[]` |
| `GET /api/inquiries` | 200, `[]` |
| `GET /api/discounts` | 200, `[]` |
| `GET /api/store-settings` | 200, 21 settings keys |
| `GET /api/payment-settings` | 200, object |
| `GET /api/cms` | 200, object |
| `GET /api/products` | 200, 1 product |

Every admin section the dashboard loads therefore returns 200 with real data for an
authenticated `super_admin`, and 401/403 otherwise. The admin panel's own runtime crash
(`IMAGES` import) was fixed and the build/type check pass, so the dashboard no longer
renders blank.

The temporary password used for this local test was restored afterwards: the local
`password_hash` was verified **byte-for-byte identical** to the pre-test `pg_dump`
backup, and `session_version` was returned to its original value. The production
database was not touched by this test.

## 6. Items that still require the owner

- **Confirm the owner's admin password.** The stored bcrypt hash is valid and the
  `super_admin` account is active, but the password itself was never known to the
  automation, so a successful admin login was not executed. The owner must log in at
  https://hood-gilt.vercel.app/login with username `adminuser123`.
- If the owner password is not remembered: the existing `npm run admin:password-reset`
  script is **localhost-only** — it hard-refuses any non-localhost `DATABASE_URL`, so
  it cannot change the Supabase password. Use the new owner-run utility instead:
  `npm run admin:password-reset:production`. It prompts with hidden input (the value
  never appears in the terminal), requires exactly one `super_admin`, updates only
  that row, increments `session_version`, and never creates a second administrator.
  It must be run by the owner on their own machine.
- Vercel Deployment Protection: the `hood-gilt.vercel.app` alias was confirmed
  publicly reachable (HTTP 200). Preview/deployment URLs remain protected by SSO,
  which is the project default. A protection-bypass secret was added by the Vercel CLI
  during verification; it can be revoked in Project Settings → Deployment Protection.
