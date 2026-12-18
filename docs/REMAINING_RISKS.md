# REMAINING RISKS — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17  
**Status:** PHASE A — Repository Revalidation

---

## 1. EXECUTIVE SUMMARY

This document tracks all known risks, blockers, and open decisions that must be resolved before the ALIMODES application can be considered production-ready. Risks are categorized by severity and phase.

---

## 2. BLOCKERS (Require User Action)

### R1 — PostgreSQL Database Not Provisioned (CRITICAL)

**Description:** No PostgreSQL database instance is available. The `DATABASE_URL` environment variable is not configured. The migration `001_initial.sql` has never been executed against a real database.

**Impact:** Backend cannot store or retrieve any persistent data. All backend code is untested against a live database.

**Required from user:**
1. Select a PostgreSQL provider (Neon, Supabase, local PostgreSQL, managed RDS, etc.)
2. Create the database
3. Provide the `DATABASE_URL` connection string securely (not in chat)
4. Approve running the migration against the database

**Mitigation:** Migration SQL is ready and validated for syntax. Database setup guide will be provided in `docs/DATABASE_SETUP.md`.

---

### R2 — Session Secret Not Configured (CRITICAL)

**Description:** `SESSION_SECRET` environment variable is not set. JWT tokens cannot be signed securely.

**Impact:** Authentication cannot function in production. Session security is compromised.

**Required from user:** Generate a strong random secret (e.g., `openssl rand -base64 64`) and set it in `.env` as `SESSION_SECRET`.

---

### R3 — Database Migration Not Approved (CRITICAL)

**Description:** Per engineering rules, migrations must not be run against any database without explicit user approval and database identity verification.

**Impact:** Schema cannot be deployed. Backend remains non-functional for data persistence.

**Required from user:** Confirm database provider, whether database is new or existing, and approve migration execution.

---

### R4 — No Test Framework (HIGH)

**Description:** No Vitest, Supertest, or Playwright is installed. Zero test coverage exists.

**Impact:** Cannot verify correctness of auth, payment, order, or database logic. Regression risk is high.

**Mitigation:** Install `vitest`, `supertest`, `@vitest/ui`. Configure test scripts. Create test files.

---

### R5 — StoreContext Not Integrated with Backend (HIGH)

**Description:** `src/context/StoreContext.tsx` still uses `localStorage` as the sole persistence layer. The API client (`src/services/api.ts`) exists but is not wired into StoreContext.

**Impact:** Frontend data is not persisted to the server. All admin mutations are local-only. Server-side validation is bypassed.

**Mitigation:** Integrate StoreContext methods with `apiClient` calls. Keep local UI state for temporary interactions only.

---

### R6 — File Upload Middleware Missing (HIGH)

**Description:** No `multer` or equivalent file upload middleware is installed. Payment receipt uploads accept metadata fields only; no actual file handling, storage, or validation exists.

**Impact:** Receipt upload endpoint cannot receive files. Product images cannot be uploaded through the API.

**Mitigation:** Install `multer` and `@types/multer`. Implement storage abstraction (local dev adapter + object storage for production).

---

### R7 — Password Reset Flow Not Implemented (HIGH)

**Description:** No password reset endpoints, token generation, token hashing, expiry, or email sending exists.

**Impact:** Users cannot recover accounts. Authentication lifecycle is incomplete.

**Mitigation:** Implement reset token endpoints with email provider abstraction.

---

### R8 — Audit Logging Middleware Missing (MEDIUM)

**Description:** `audit_logs` table exists in migration but no middleware or service code writes to it.

**Impact:** No accountability trail for administrative actions.

**Mitigation:** Create audit logging service and middleware.

---

## 3. TECHNICAL RISKS

### R9 — No `.env` File (MEDIUM)

**Description:** `.env` does not exist. Only `.env.example` with placeholder values.

**Impact:** Backend cannot start without `DATABASE_URL` and `SESSION_SECRET`. Frontend needs `VITE_API_URL`.

**Mitigation:** Create `.env.example` files with all required variables. Document which values must be provided by the user.

---

### R10 — No Migration History Tracking (MEDIUM)

**Description:** The `001_initial.sql` migration has no migration tracking table (`schema_migrations` or equivalent). No duplicate execution protection.

**Impact:** Migration could be applied multiple times, causing errors on CREATE TABLE statements.

**Mitigation:** Add a migration history table and migration runner script.

---

### R11 — Frontend/Backend Port Mismatch Risk (LOW)

**Description:** Frontend runs on port 3000, backend on port 3001. CORS is configured for `http://localhost:3000`. In production, origins must match actual deployment URLs.

**Impact:** CORS errors if frontend and backend are deployed to different origins without updating configuration.

**Mitigation:** Make `CORS_ORIGIN` configurable via environment variable.

---

### R12 — Deployment Platform Not Selected (MEDIUM)

**Description:** No hosting platform selected for the Express backend. Vercel serverless functions do not support long-running Express processes without adaptation.

**Impact:** Backend may not be deployable to the intended platform without architectural changes.

**Mitigation:** Evaluate deployment target (VPS, Railway, Render, Fly.io, or Vercel with serverless API routes).

---

### R13 — External Provider Credentials Missing (MEDIUM)

**Description:** Payment provider, email provider, and object storage credentials are not available.

**Impact:** Online payments, password reset emails, and secure file storage cannot be fully configured.

**Mitigation:** Implement sandbox/testing paths. Document production configuration requirements. Mark production features as "BLOCKED BY EXTERNAL CONFIGURATION" until credentials provided.

---

### R14 — package-lock.json Present but Unverified (LOW)

**Description:** `package-lock.json` exists (created during `npm install --legacy-peer-deps`) but dependency integrity has not been audited.

**Impact:** Potential vulnerability in dependencies.

**Mitigation:** Run `npm audit` and address findings.

---

## 4. RISK MATRIX

| ID | Risk | Severity | Likelihood | Phase | Blocker? |
|----|------|----------|------------|-------|----------|
| R1 | PostgreSQL not provisioned | CRITICAL | Certain | B | Yes |
| R2 | Session secret not configured | CRITICAL | Certain | B | Yes |
| R3 | Migration not approved | CRITICAL | Certain | C | Yes |
| R4 | No test framework | HIGH | Certain | J | Yes |
| R5 | StoreContext not API-integrated | HIGH | Certain | E | No |
| R6 | No file upload middleware | HIGH | Certain | F | No |
| R7 | No password reset flow | HIGH | Certain | G | No |
| R8 | No audit logging middleware | MEDIUM | Certain | H | No |
| R9 | No .env file | MEDIUM | Certain | B | No |
| R10 | No migration history tracking | MEDIUM | Certain | C | No |
| R11 | Port/CORS mismatch risk | LOW | Possible | L | No |
| R12 | Deployment platform not selected | MEDIUM | Possible | L | No |
| R13 | External provider credentials missing | MEDIUM | Certain | F/G | No |
| R14 | Dependency audit not run | LOW | Possible | J | No |

---

## 5. DECISIONS REQUIRED FROM USER

1. **Database provider:** Which PostgreSQL hosting (Neon, Supabase, local, RDS, etc.)?
2. **Database state:** Is this a new database or does it contain existing data?
3. **Connection environment:** Development or production connection?
4. **Migration approval:** Approved to run `001_initial.sql` against the database?
5. **Deployment platform:** Where will the Express backend be hosted?
6. **Payment provider:** Which payment gateway (if any) for online payments?
7. **Email provider:** Which service for password reset emails?
8. **Object storage:** Which S3-compatible service for receipts/product images?

---

## 6. WORK THAT CAN PROCEED WITHOUT USER INPUT

- [x] Create `docs/DATABASE_SETUP.md` and `docs/DATABASE_MIGRATIONS.md`
- [x] Create `docs/FILE_STORAGE.md`, `docs/AUTHENTICATION.md`, `docs/AUDIT_LOGGING.md`
- [x] Create `docs/PAYMENT_INTEGRATION.md`, `docs/ORDER_LIFECYCLE.md`
- [x] Create `docs/TESTING.md`, `docs/PERFORMANCE.md`, `docs/ACCESSIBILITY.md`
- [x] Create `docs/DEPLOYMENT.md`, `docs/ENVIRONMENT_VARIABLES.md`, `docs/OPERATIONS.md`
- [x] Create `docs/BACKUP_AND_RESTORE.md`, `docs/PRODUCTION_CHECKLIST.md`
- [ ] Install test framework (vitest, supertest)
- [ ] Write unit tests for pure functions (validation, price calc)
- [ ] Write migration runner with history tracking
- [ ] Implement password reset endpoints
- [ ] Implement audit logging middleware
- [ ] Install multer for file uploads
- [ ] Integrate StoreContext with API client
- [ ] Run TypeScript check and production build after changes

---

## 7. GIT STATE

- Branch: `main`
- Recovery commit: `a188ffd`
- Working tree: clean
- Remote: none
