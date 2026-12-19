# HOOD SECURITY READINESS

**Project:** HOOD  
**Date:** 2026-12-18 (production-readiness audit)

This is a code/config audit status, not a live penetration test or deployed-production verification.

---

## 1. Authentication & Sessions

| Control | Actual implementation | Status |
|---------|------------------------|--------|
| Password hashing | `bcryptjs` with configurable cost (`BCRYPT_COST`, default 12) | PASS |
| Password verification | `bcrypt.compare()` | PASS |
| JWT access tokens | `jsonwebtoken`, 24h expiry | PASS |
| Token storage | HttpOnly cookie `sessionToken` + Bearer header fallback | PASS |
| Cookie attributes | `HttpOnly`, `SameSite=Strict`, `Secure` in production, `Path=/` | PASS (code) |
| Session expiration | `SESSION_MAX_AGE_MS` (default 24h) | PASS |
| Logout | Clears session cookie | PASS |
| Auth rate limiting | `authRateLimiter` on register/login/password-reset routes | PASS |
| Generic auth errors | Login/reset flows avoid enumeration in service responses | PASS (code review) |
| Admin bootstrap | No seed/bootstrap endpoint/script | **PENDING (manual)** |

---

## 2. Authorization / Access Control

| Control | Actual implementation | Status |
|---------|------------------------|--------|
| Role-based access control | Roles: `super_admin`, `administrator`, `editor`, `support` | PASS |
| Protected admin routes | `authenticate` + `authorize(...)` middleware | PASS |
| Public registration restriction | Public register forces `editor` role | PASS |
| Product visibility | Public sees published only; non-published status filters blocked for public | PASS |
| Optional auth for product reads | `optionalAuth` used on product GET routes | PASS |
| Upload auth | Upload/receipt endpoints require admin/staff roles | PASS (but limits public receipt flow) |

---

## 3. API / Platform Security

| Control | Actual implementation | Status |
|---------|------------------------|--------|
| SQL injection protection | Parameterized `pg` queries | PASS |
| Helmet security headers | Enabled in Express app | PASS |
| CORS | Configured with `credentials: true` and configured origin | PASS (needs correct prod env) |
| Global rate limiting | Enabled | PASS |
| Body size limit | JSON/urlencoded limit `10mb` | PASS (note: larger than upload limit) |
| Error handling | Centralized error handler; stack details not exposed in prod mode | PASS |
| Trust proxy | `app.set('trust proxy', 1)` | PASS for Vercel/proxy |
| Health endpoint | `/api/health` (+ `/health`) returns DB/migration status, 503 when DB disconnected | PASS |

---

## 4. Password Reset

| Control | Actual implementation | Status |
|---------|------------------------|--------|
| Reset token generation | Random token (service/repo implementation) | PASS (code present) |
| Hashed token storage | SHA-256 hash stored in DB (per service/repo design) | PASS (code/docs) |
| Expiration | 1 hour | PASS |
| Single-use token | Marked used after confirmation | PASS |
| Enumeration protection | Generic response message | PASS |
| Email delivery | `DevEmailService` logs reset URL/token to console | **NOT PROD-READY** |

---

## 5. File Uploads

| Control | Actual implementation | Status |
|---------|------------------------|--------|
| Auth required | Admin/staff roles required | PASS |
| MIME/ext validation | PNG/JPEG/JPG/WEBP allowlist | PASS |
| Size limit | 5 MB default (`UPLOAD_MAX_SIZE_MB`) | PASS |
| Random filenames | UUID-based names | PASS |
| Local storage path safety | Server-controlled path (`UPLOAD_DIR`) | PASS (basic) |
| Durable production storage | Local disk (`/tmp/hood-uploads` on Vercel) | **FAIL / NOT PROD-READY** |
| Public receipt upload | Not supported by current auth model | **PENDING product decision** |

---

## 6. Audit Logging

| Control | Actual implementation | Status |
|---------|------------------------|--------|
| Audit log table | `audit_logs` exists in migration | PASS |
| Auth/order/product admin actions logged (selected) | Present in controllers/services | PASS (partial by design) |
| No audit log delete/update API | No endpoint exposed | PASS (by inspection) |

---

## 7. Cookies / Deployment Notes (Vercel)

- Recommended production is **same-origin** frontend + `/api` on one Vercel project.
- Current cookies use `SameSite=Strict`, which is compatible with same-origin.
- If frontend and backend are deployed on different domains, current cookie settings will likely break auth; would require `SameSite=None; Secure`, CORS allowlist, and CSRF review.
- No cross-origin production deployment was verified.

---

## 8. Known Security / Readiness Gaps

| Gap | Severity | Status / Action |
|-----|----------|-----------------|
| No live Supabase/Vercel production env verification | High | Manual: provision/link/configure and test |
| No admin bootstrap path | High | Manual SQL bootstrap after migration (approved) |
| Password reset emails not actually sent | Medium | Configure SMTP/transactional email provider |
| Durable upload storage missing | Medium | Implement Supabase Storage/S3 before relying on uploads |
| Receipt upload not customer-accessible | Medium | Design decision + backend flow if needed |
| SSL DB config uses `rejectUnauthorized: false` when SSL enabled | Low/Medium | Acceptable for some hosted setups; tighten with CA validation when feasible |
| No RLS policies in migrations | Medium | Backend-only access model must remain enforced; add RLS if using Supabase client-side access later |

---

## 9. Production Checklist (Manual)

- [ ] Vercel project created/linked to `alishojaeix/hood`
- [ ] `DATABASE_URL` set in Vercel (HOOD Supabase)
- [ ] `SESSION_SECRET` set in Vercel (64+ chars random)
- [ ] Same-origin `VITE_API_URL` unset or `/api`
- [ ] `FRONTEND_URL` / `CORS_ORIGIN` set to real production domain
- [ ] HTTPS active (Vercel)
- [ ] Migrations approved and executed on correct HOOD DB
- [ ] `/api/health` verified on deployment
- [ ] Admin user bootstrapped manually
- [ ] Password reset provider configured (if needed)
- [ ] Durable object storage configured (if uploads needed)
- [ ] No secrets committed

No secrets were exposed or committed by this audit.
