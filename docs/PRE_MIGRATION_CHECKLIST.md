# PRE-MIGRATION CHECKLIST — HOOD

**Project:** HOOD  
**Date:** 2026-12-18  
**Phase:** G — Pre-Migration Documentation  
**Database:** Supabase PostgreSQL (preferred, not yet provisioned)

---

## Instructions

Use checkboxes to track progress. Separate verified prerequisites from failed/missing items. Identify user decisions clearly. Nothing in this checklist authorizes migration execution.

---

## Section 1: Verified Prerequisites (Complete)

- [x] Migration files exist: `server/migrations/001_initial.sql`, `server/migrations/002_password_reset_tokens.sql`
- [x] Migration runner implemented: `server/utils/migrationRunner.ts`
- [x] Migration history tracking: `schema_migrations` table (auto-created on first run)
- [x] Duplicate migration prevention: implemented in runner
- [x] Transaction-safe migration execution: each file wrapped in `BEGIN`/`COMMIT`
- [x] Rollback on partial failure: implemented
- [x] TypeScript check passes: `tsc --noEmit`
- [x] Frontend production build passes: `vite build`
- [x] Unit tests pass: `vitest run` (36 tests, 0 failed)
- [x] Dependency audit passes: `npm audit --omit=dev` (0 vulnerabilities)
- [x] Environment validation: `server/config/index.ts` validates `DATABASE_URL` and `SESSION_SECRET`
- [x] `.env.example` exists with placeholder values (no real secrets)
- [x] `.env` is gitignored (not committed)
- [x] Git recovery commit `a188ffd` exists and is reachable
- [x] Git implementation commit `4f262fb` exists and is HEAD
- [x] Working tree is clean

---

## Section 2: Failed Prerequisites (Must Be Resolved Before Migration)

- [ ] PostgreSQL database not provisioned (Supabase or other)
- [ ] `DATABASE_URL` not configured in `.env`
- [ ] `SESSION_SECRET` not configured in `.env`
- [ ] No `.env` file exists (only `.env.example`)
- [ ] Migration never executed against a real database
- [ ] Backend never connected to a live PostgreSQL instance
- [ ] ~~Schema-to-code consistency issues unresolved (snake_case vs camelCase)~~ **RESOLVED** — caseMapper utility
- [ ] ~~Frontend/backend type structural mismatch unresolved~~ **RESOLVED** — apiMappers utility

---

## Section 3: Missing Configuration

| Item | Required Value | Source | Status |
|------|---------------|--------|--------|
| `DATABASE_URL` | `postgresql://user:password@host:port/database?sslmode=require` | User's Supabase project dashboard | NOT SET |
| `SESSION_SECRET` | 64+ character random string | `openssl rand -base64 64` | NOT SET |
| `NODE_ENV` | `production` | User deployment config | NOT SET |
| `PORT` | Backend port (e.g., 3001) | User hosting config | NOT SET |
| `CORS_ORIGIN` | Frontend production URL | User's Vercel domain | NOT SET |
| `FRONTEND_URL` | Frontend production URL | User's Vercel domain | NOT SET |
| `VITE_API_BASE_URL` | Backend production URL | User's backend host | NOT SET (frontend) |

---

## Section 4: User Decisions Required

| # | Decision | Options | Why Needed |
|---|----------|---------|------------|
| D1 | PostgreSQL provider | Supabase (preferred), Neon, local, RDS | Database must be provisioned |
| D2 | Is this a new database or existing? | New / Existing | Affects migration safety and data preservation |
| D3 | Connection environment | Development / Production | Affects SSL and pool configuration |
| D4 | Connection method | Direct / Session Pooler / Transaction Pooler | Affects `pg` compatibility |
| D5 | Backend hosting provider | Railway, Render, VPS, etc. (not selected) | Affects deployment architecture |
| D6 | Approval to run migrations | Yes / No | Required before any migration execution |

---

## Section 5: Migration Execution Prerequisites

All of the following must be complete before running `npm run db:migrate`:

- [ ] User confirms database provider (D1)
- [ ] User confirms database state: new vs existing (D2)
- [ ] User confirms environment: development vs production (D3)
- [ ] User provides `DATABASE_URL` securely (not in chat)
- [ ] User generates and provides `SESSION_SECRET` securely
- [ ] User approves migration execution (D6)
- [ ] Database backup arranged (if existing data)
- [ ] Migration `schema_migrations` table does not already exist with conflicting versions
- [ ] No other deployment instance running migrations concurrently

---

## Section 6: Post-Migration Verification

After migration execution (pending user approval):

- [ ] Run `npm run db:migrate:status` — confirm both migrations show `[APPLIED]`
- [ ] Verify `schema_migrations` table contains `001_initial.sql` and `002_password_reset_tokens.sql`
- [ ] Verify 20 total DB tables exist after migrations (19 app tables + `schema_migrations`)
- [ ] Verify backend health endpoint returns `database: "connected"`
- [ ] Verify backend can perform a read query (e.g., `SELECT count(*) FROM users`)
- [ ] Verify backend can perform a write query (e.g., insert test user, then delete)

---

## Section 7: Items That Block Migration (Do Not Proceed Until Resolved)

| Blocker | Description |
|---------|-------------|
| No database instance | Supabase PostgreSQL (or other) must be provisioned first |
| No `DATABASE_URL` | Required for backend to connect |
| No `SESSION_SECRET` | Required for JWT signing |
| No migration approval | User approval required per safety rules |

---

## Section 8: Sign-Off

| Item | Status | Date |
|------|--------|------|
| Checklist reviewed | Pending | — |
| Database provisioned | Pending | — |
| Environment configured | Pending | — |
| Migration approved | Pending | — |
| Migration executed | Pending | — |
| Post-migration verified | Pending | — |

**MIGRATION EXECUTION IS BLOCKED** until all Section 5 prerequisites are complete and user approval is obtained.
