# PRODUCTION BLOCKERS — HOOD

**Project:** HOOD  
**Date:** 2026-12-18  
**Phase:** G — Pre-Migration Documentation

---

## How to Read This Document

- **Blocker:** An issue that prevents production deployment or safe migration execution. Must be resolved before production.
- **Recommendation:** A suggested improvement that does not block production but is advised.
- **User approval required:** Indicates the user must make a decision or take action.

Never mark an unresolved blocker as completed.

---

## Blocker B-01: No PostgreSQL Database Provisioned

| Field | Value |
|-------|-------|
| ID | B-01 |
| Severity | CRITICAL |
| Description | No PostgreSQL database instance exists. The `DATABASE_URL` environment variable is not configured. The backend cannot store or retrieve persistent data. |
| Affected files | `server/config/index.ts`, `server/utils/db.ts`, `server/.env.example` |
| Evidence | `npm run db:migrate` would fail with missing `DATABASE_URL`. Config validation throws on startup. |
| Risk | Application cannot function. All backend API endpoints requiring database access will fail. |
| Recommended resolution | Provision Supabase PostgreSQL (user's preferred provider). Obtain `DATABASE_URL` from provider dashboard. Add to `.env` (never commit). |
| User approval required | Yes — user must select provider and provision database |

---

## Blocker B-02: No Session Secret Configured

| Field | Value |
|-------|-------|
| ID | B-02 |
| Severity | CRITICAL |
| Description | `SESSION_SECRET` environment variable is not set. JWT tokens cannot be signed securely. Authentication cannot function in production. |
| Affected files | `server/config/index.ts`, `server/services/authService.ts`, `server/.env.example` |
| Evidence | Config validation requires `SESSION_SECRET`. Without it, server throws on startup. |
| Risk | Authentication completely broken. Session security compromised. |
| Recommended resolution | Generate strong random secret: `openssl rand -base64 64`. Add to `.env` as `SESSION_SECRET`. |
| User approval required | Yes — user must generate and configure secret |

---

## Blocker B-03: Migration Not Executed Against Real Database

| Field | Value |
|-------|-------|
| ID | B-03 |
| Severity | HIGH |
| Description | Migration files `001_initial.sql` and `002_password_reset_tokens.sql` have never been executed against a live PostgreSQL database. Schema existence unproven. |
| Affected files | `server/migrations/001_initial.sql`, `server/migrations/002_password_reset_tokens.sql`, `server/utils/migrationRunner.ts` |
| Evidence | `schema_migrations` table does not exist. No tables created. |
| Risk | Backend has no tables to query. All data operations fail. |
| Recommended resolution | After database provisioning and user approval, run `npm run db:migrate`. Verify with `npm run db:migrate:status`. |
| User approval required | Yes — explicit approval required before migration execution |

---

## Blocker B-04: Snake_case / CamelCase Runtime Mismatch — RESOLVED

| Field | Value |
|-------|-------|
| ID | B-04 |
| Severity | HIGH |
| Status | **RESOLVED** |
| Description | Database columns use snake_case (e.g., `category_id`, `price_cents`, `created_at`). TypeScript interfaces and repositories expect camelCase (e.g., `categoryId`, `priceCents`, `createdAt`). |
| Affected files | `server/utils/caseMapper.ts`, `server/repositories/baseRepository.ts`, `server/repositories/*.ts` |
| Resolution | `caseMapper` utility (`server/utils/caseMapper.ts`) provides `toCamelCaseObject()` which recursively converts all snake_case keys in PostgreSQL query results to camelCase. All repositories apply this transformation to every database row before returning it. |
| Evidence | `tests/unit/caseMapper.test.ts` — 12 tests passing. All repository methods now wrap results with `toCamelCaseObject()`. |
| User approval required | No — implementation fix |

---

## Blocker B-05: Frontend/Backend Type Structural Mismatch — RESOLVED

| Field | Value |
|-------|-------|
| ID | B-05 |
| Severity | HIGH |
| Status | **RESOLVED** |
| Description | Frontend `src/types.ts` and backend `server/types.ts` have structurally different interfaces for the same entities (Product, Order, Customer, DiscountCode). Property names, types, and field sets differ. |
| Affected files | `server/utils/apiMappers.ts`, `server/controllers/*.ts` |
| Resolution | `apiMappers` utility (`server/utils/apiMappers.ts`) provides mapping functions (`mapProductToApi`, `mapOrderToApi`, `mapCustomerToApi`, `mapDiscountToApi`, `mapCategoryToApi`, `mapPaymentSettingsToApi`, `mapStoreSettingsToApi`, `mapInquiryToApi`, `mapCmsToApi`) that convert backend entity shapes to the frontend API contract shapes. Transformations include cents → regular numbers, Date → ISO 8601 string, field name alignment, and safe defaults for missing fields. |
| Evidence | `tests/unit/apiMappers.test.ts` — 24 tests passing. All controller responses now use API mappers. |
| User approval required | No — implementation fix |

---

## Blocker B-06: No Email Provider Configured

| Field | Value |
|-------|-------|
| ID | B-06 |
| Severity | MEDIUM |
| Description | Password reset emails cannot be sent. `DevEmailService` logs reset tokens to console instead of sending email. Production password reset is non-functional. |
| Affected files | `server/services/emailService.ts` |
| Evidence | `DevEmailService.sendPasswordReset` only `console.log`s the reset URL. |
| Risk | Users cannot reset passwords in production. Account recovery broken. |
| Recommended resolution | Configure SMTP, SendGrid, AWS SES, or other transactional email provider. Implement `EmailService` interface with real provider. |
| User approval required | Yes — user must select and configure email provider |

---

## Blocker B-07: No Payment Provider Credentials

| Field | Value |
|-------|-------|
| ID | B-07 |
| Severity | MEDIUM |
| Description | Online payment gateway integration not configured. Card-to-card manual verification is available but no real payment provider is connected. |
| Affected files | `server/controllers/paymentController.ts`, `server/routes/payments.ts` |
| Evidence | Payment controller supports `card_to_card` provider. No gateway provider implemented. |
| Risk | Online payments cannot be processed. Only manual card-to-card with admin receipt verification. |
| Recommended resolution | When payment provider credentials are available, implement provider adapter following the existing payment abstraction. |
| User approval required | Yes — user must select and configure payment provider |

---

## Blocker B-08: No Object Storage Credentials

| Field | Value |
|-------|-------|
| ID | B-08 |
| Severity | MEDIUM |
| Description | File uploads stored on local disk (`./server/uploads`). Production should use S3-compatible object storage with signed URLs for receipts. No object storage credentials configured. |
| Affected files | `server/middleware/upload.ts`, `server/routes/uploads.ts`, `server/.env.example` |
| Evidence | `upload.diskStorage` writes to local filesystem. `UPLOAD_DIR="./server/uploads"`. |
| Risk | Receipts and product images stored locally — not suitable for multi-instance or production scaling. Local disk not backed up by default. |
| Recommended resolution | Configure S3-compatible object storage (MinIO, AWS S3, etc.). Implement signed URL generation for private receipt access. |
| User approval required | Yes — user must select and configure object storage |

---

## Blocker B-09: No Backend Hosting Provider Selected

| Field | Value |
|-------|-------|
| ID | B-09 |
| Severity | MEDIUM |
| Description | The Express backend requires a persistent Node.js hosting service. No provider has been selected or approved. |
| Affected files | `server/index.ts`, `docs/DEPLOYMENT.md` |
| Evidence | Backend entry point `server/index.ts` listens on configurable port. No deployment configuration exists. |
| Risk | Backend cannot be deployed to production. |
| Recommended resolution | User selects backend hosting provider (Railway, Render, VPS, Fly.io, etc.). Document deployment procedure. |
| User approval required | Yes — user must select hosting provider |

---

## Blocker B-10: Migration Concurrency Risk — RESOLVED

| Field | Value |
|-------|-------|
| ID | B-10 |
| Severity | LOW |
| Status | **RESOLVED** |
| Description | Migration runner previously had no locking mechanism. Two deployment instances running migrations simultaneously could conflict. |
| Affected files | `server/utils/migrationRunner.ts` |
| Resolution | Added PostgreSQL advisory lock (`pg_advisory_lock` / `pg_advisory_unlock`) with a consistent key (`0x484f4f44`). The lock is acquired before checking/running migrations and released in a `finally` block, ensuring it's released even on failure. Each migration file runs within a transaction (`BEGIN`/`COMMIT`). |
| Evidence | `tests/unit/migrationRunner.test.ts` — 7 tests passing, verifying lock acquisition, release on success, release on failure, and consistent lock key. |
| User approval required | No — implementation fix |

---

## Blocker B-11: Transaction Pooler Incompatibility Risk

| Field | Value |
|-------|-------|
| ID | B-11 |
| Severity | LOW |
| Description | Supabase Transaction Pooler (port 6543) does not support prepared statements. The `pg` library may use prepared statements for parameterized queries (`pool.query(text, params)`). |
| Affected files | `server/utils/db.ts` |
| Evidence | `pg.Pool` with parameterized queries may prepare statements internally. |
| Risk | Using Transaction Pooler could cause "prepared statement already exists" errors. |
| Recommended resolution | Use Direct Connection (port 5432) or Session Pooler (port 5432) for persistent Express backend. Avoid Transaction Pooler unless prepared statement usage is confirmed absent. |
| User approval required | No — configuration recommendation |

---

## Summary Table

| ID | Severity | Status | User Approval Required? |
|----|----------|--------|------------------------|
| B-01 | CRITICAL | OPEN | Yes |
| B-02 | CRITICAL | OPEN | Yes |
| B-03 | HIGH | OPEN | Yes |
| B-04 | HIGH | **RESOLVED** | No |
| B-05 | HIGH | **RESOLVED** | No |
| B-06 | MEDIUM | OPEN | Yes |
| B-07 | MEDIUM | OPEN | Yes |
| B-08 | MEDIUM | OPEN | Yes |
| B-09 | MEDIUM | OPEN | Yes |
| B-10 | LOW | **RESOLVED** | No |
| B-11 | LOW | OPEN | No |

**Open blockers: 8 (2 CRITICAL, 1 HIGH, 4 MEDIUM, 1 LOW)**
**Resolved blockers: 3 (3 HIGH)**

**Production is NOT ready** until CRITICAL (B-01, B-02) and HIGH (B-03) open blockers are resolved.
