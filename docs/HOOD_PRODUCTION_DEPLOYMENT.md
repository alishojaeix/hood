# HOOD PRODUCTION DEPLOYMENT — Vercel

**Project:** HOOD  
**GitHub:** https://github.com/alishojaeix/hood  
**Branch:** `main`  
**Target Vercel project:** `hood` (to be created/linked by user)  
**Date:** 2026-12-18 (updated for production-readiness audit)

---

## 1. Deployment Architecture (Actual Repo State)

HOOD is prepared for a **single Vercel project** deployment:

- Frontend: Vite static build (`dist/`)
- Backend: Express app exported as a Vercel function entry (`api/index.ts` → `server/index.ts` `createApp()`)
- Database: Supabase PostgreSQL (`hood-production` in HOOD org) — **not provisioned/connected in this audit**
- API routing: same-origin `/api/*` requests rewritten to `/api` serverless function

```
Browser (React SPA)
  ├─ same-origin /api/*  -> Vercel Serverless Function (api/index.ts / Express)
  │                        -> Supabase PostgreSQL (DATABASE_URL)
  └─ /*                  -> dist/index.html (SPA fallback)
```

This same-origin model is the recommended production path because auth uses HttpOnly cookies (`SameSite=Strict`).

---

## 2. Vercel Project Configuration

| Setting | Value |
|---------|-------|
| Project name | `hood` |
| GitHub repository | `alishojaeix/hood` |
| Production branch | `main` |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm install` |
| Development command | `npm run dev` |
| Root directory | `/` (repo root) |

**Actual `vercel.json` (source of truth):**

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "devCommand": "npm run dev",
  "installCommand": "npm install",
  "rewrites": [
    { "source": "/api/(.*)", "destination": "/api" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Notes:
- No legacy `routes`/`version: 2` config is used.
- `/api/*` is rewritten to the serverless function entry (`api/index.ts`), not to `/server/index.ts`.
- Health endpoint is available at `/api/health` (also `/health` on direct server runtime).

---

## 3. Environment Variables (Vercel Dashboard)

Set secrets in Vercel Project Settings (Production/Preview/Development as appropriate). **Never commit real values.**

### Frontend (Vite)

| Variable | Required | Recommended production value | Notes |
|----------|----------|-----------------------------|-------|
| `VITE_API_URL` | No (same-origin) | *(unset)* or `/api` | Frontend defaults to `/api` in production builds when unset. If set, it must be a public URL/path only (no secrets). |

### Backend (Serverless / Express)

| Variable | Required | Recommended production value | Notes |
|----------|----------|-----------------------------|-------|
| `DATABASE_URL` | Yes | Supabase Postgres connection string | Secret. Use Supabase pooler/direct string appropriate for runtime/migrations (see DB doc). |
| `SESSION_SECRET` | Yes | 64+ char random secret | Secret. Generate locally (`openssl rand -base64 64`). |
| `NODE_ENV` | No | `production` (Vercel also sets) | Config validates required vars only; app behavior checks production mode. |
| `SESSION_MAX_AGE_MS` | No | `86400000` (default) | JWT/cookie max age in ms. |
| `BCRYPT_COST` | No | `12` | Password hash cost. |
| `CORS_ORIGIN` | No for same-origin | Same-origin frontend URL or unset | For same-origin Vercel `/api`, CORS is not the primary path; keep aligned if set. Required for cross-origin frontend. |
| `FRONTEND_URL` | No for same-origin | Same-origin frontend URL or unset | Used for reset links and config defaults. |
| `UPLOAD_MAX_SIZE_MB` | No | `5` | Upload limit. |
| `UPLOAD_DIR` | No | `/tmp/hood-uploads` on Vercel default | Ephemeral on Vercel serverless; not durable storage. |
| `DB_POOL_MAX` | No | `1` on Vercel default | Keep small for serverless/pooler. Increase only with care. |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | Global rate limit window. |
| `RATE_LIMIT_MAX` | No | `100` | Global rate limit max. |
| `AUTH_RATE_LIMIT_MAX` | No | `5` | Auth endpoint rate limit max. |

**Never expose in frontend (`VITE_*`)**: `DATABASE_URL`, `SESSION_SECRET`, any DB credentials, tokens, or service-role keys.

---

## 4. Supabase / Database Deployment Notes

- Target: Supabase PostgreSQL project `hood-production` in org `HOOD` (separate from ALIMODES).
- Migrations exist in `server/migrations/` and are **not executed** by this audit.
- Migration runner exists (`server/utils/migrationRunner.ts`) and npm scripts exist (`db:migrate`, `db:migrate:status`).
- Migration execution requires explicit user approval and correct target DB confirmation.
- For Vercel serverless runtime, prefer Supabase **transaction pooler** connection for app runtime; use **direct/session** connection for migrations/admin SQL tasks. Validate in Supabase dashboard for the chosen mode.

---

## 5. Deployment Checklist (Current Audit Status)

| Item | Status | Notes |
|------|--------|-------|
| GitHub repo connected (origin) | PASS | `https://github.com/alishojaeix/hood.git` |
| Local git sync to `origin/main` | FAIL/PENDING | Local `main` is behind `origin/main` and has uncommitted/untracked local work; no push/commit performed |
| Vercel project linked locally (`.vercel`) | PENDING | No `.vercel` directory found |
| Vercel config (repo) | PASS | `vercel.json` uses modern rewrites for SPA + `/api` |
| Frontend build | PASS | `npm run build` succeeded |
| TypeScript check | PASS | `npx tsc --noEmit` succeeded |
| Tests | PASS | `npm test` passed (71/71) |
| Supabase project provisioned | PENDING (manual) | User must create/confirm `hood-production` in HOOD org |
| `DATABASE_URL` configured in Vercel | PENDING (manual) | Secret; do not commit |
| `SESSION_SECRET` configured in Vercel | PENDING (manual) | Secret; do not commit |
| Migrations executed on production DB | PENDING (manual + approval) | Audit only; no execution performed |
| Production deployment completed | PENDING (manual) | Requires Vercel linkage + env vars + DB |
| Production health check verified | PENDING (manual) | Verify `/api/health` returns DB connected/migrations status |

---

## 6. Deployment Steps (Manual / Approval-Gated)

1. Confirm local git state and sync strategy (local work is ahead/dirty relative to a clean commit; remote `origin/main` is ahead of local). Do **not** discard work.
2. Create/confirm Supabase org/project: `HOOD` / `hood-production`.
3. Obtain Supabase connection string(s) (runtime pooler + migration direct/session as needed).
4. Generate `SESSION_SECRET` locally (`openssl rand -base64 64`).
5. Create Vercel project `hood` and connect GitHub repo `alishojaeix/hood` (`main`).
6. Configure Vercel env vars (Production/Preview): `DATABASE_URL`, `SESSION_SECRET`, and optional settings from section 3.
7. **Before migrations:** confirm target DB is empty/new HOOD DB, backup/export if any data exists, and get explicit user approval.
8. Run migrations against production DB (`npm run db:migrate` or equivalent with approved environment). Verify with `npm run db:migrate:status`.
9. Deploy (or trigger deploy) on Vercel.
10. Verify:
    - `https://<your-vercel-domain>/api/health` returns `status: ok` and `database: connected`
    - Frontend loads on same domain
    - Admin login works (`/api/auth/login`) and protected routes enforce auth
    - Public storefront loads published products

---

## 7. Known Limitations / Manual Actions

- **No admin bootstrap endpoint/seed exists.** After migrations, create the first admin user manually via SQL (insert into `users` with bcrypt password hash) or an approved one-off script.
- **File uploads are not production-durable.** Current uploads use local disk (`UPLOAD_DIR`, default `/tmp/hood-uploads` on Vercel) and `/uploads` static serving; this is ephemeral on serverless and not shared across instances.
- **Receipt upload endpoint is admin/staff-protected.** Public checkout cannot upload receipts via API unless product flow/backend auth is redesigned.
- **Password reset email delivery is dev-only.** `DevEmailService` logs reset links/tokens to server logs/console; configure real SMTP/transactional provider before relying on password reset in production.
- **Cross-origin deployment not fully configured.** Same-origin `/api` is supported. A split frontend/backend domain would require CORS/cookie strategy changes (`SameSite=None; Secure`, trusted origins) and end-to-end verification.
- **No live Vercel/Supabase verification performed** in this audit because credentials/linkage/deployment were not available.

---

## 8. Rollback / Safety

| Scenario | Action |
|----------|--------|
| Bad deploy | Roll back to previous Vercel deployment |
| Bad config/env | Fix env vars in Vercel and redeploy (no secret rotation in git) |
| Migration failure | Stop; migrations are forward-only/non-idempotent; restore/repair based on DB state and backup |
| Session compromise | Rotate `SESSION_SECRET` and force re-login |
| Data issue | Restore from Supabase backup/PITR (if enabled) |

No destructive DB actions were performed during this audit.
