# HOOD ENVIRONMENT VARIABLES

**Project:** HOOD  
**Date:** 2026-12-18 (updated for production-readiness audit)

This document reflects the **actual variables read by the code** (`server/config/index.ts`, `server/utils/db.ts`, `src/services/api.ts`).

## 1. Backend Environment Variables (Vercel / `server/.env`)

| Variable | Required | Default (code) | Purpose | Secret? | Production note |
|----------|----------|----------------|---------|---------|-----------------|
| `DATABASE_URL` | **Yes** | none (startup fails if missing) | PostgreSQL connection string | **Yes** | Supabase `hood-production` connection string. Use pooler for Vercel runtime if appropriate; direct/session for migrations. |
| `SESSION_SECRET` | **Yes** | none (startup fails if missing) | JWT signing secret | **Yes** | Generate locally (`openssl rand -base64 64`). Rotate if compromised. |
| `PORT` | No | `3001` | Local server port | No | Vercel provides `PORT`; local/dev convenience only. |
| `NODE_ENV` | No | `development` | Runtime mode | No | Vercel sets production automatically; app also detects `VERCEL`. |
| `SESSION_MAX_AGE_MS` | No | `86400000` (24h) | Session/JWT cookie max age | No | Keep aligned with security policy. |
| `BCRYPT_COST` | No | `12` | bcrypt hash cost | No | Higher = slower logins/registration. |
| `CORS_ORIGIN` | No | Prod: `https://$VERCEL_URL` if present else `false`; Dev: `http://localhost:3000` | CORS allowed origin | No | Same-origin Vercel `/api` is recommended. Set explicitly for custom domain or cross-origin deployments. |
| `FRONTEND_URL` | No | Prod: `https://$VERCEL_URL` if present else empty; Dev: `http://localhost:3000` | Password reset link base URL | No | Set to canonical production frontend URL (e.g. `https://<domain>`). |
| `UPLOAD_MAX_SIZE_MB` | No | `5` | Max upload size (MB) | No | Applies to multer upload middleware. |
| `UPLOAD_DIR` | No | Serverless/Vercel: `/tmp/hood-uploads`; local: `./server/uploads` | Local disk upload path | No | **Ephemeral on Vercel**. Not durable production storage. |
| `DB_POOL_MAX` | No | Serverless/Vercel: `1`; otherwise `5` | pg pool max connections | No | Keep low on serverless to avoid exhausting Supabase connections. |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | Global rate limit window (ms) | No | Tune for production traffic. |
| `RATE_LIMIT_MAX` | No | `100` | Global max requests/window | No | Applies to API routes. |
| `AUTH_RATE_LIMIT_MAX` | No | `5` | Auth max requests/window | No | Applies to register/login/reset endpoints. |

### Backend variables present in code but not required to set manually

| Variable | Source | Purpose |
|----------|--------|---------|
| `VERCEL` | Vercel runtime | Used to detect serverless/runtime defaults (`isServerless`, DB pool default, SSL behavior). |
| `VERCEL_URL` | Vercel runtime | Fallback for `CORS_ORIGIN`/`FRONTEND_URL` when not explicitly set. |

## 2. Frontend Environment Variables (Vercel / `.env.local`)

| Variable | Required | Default (code) | Purpose | Secret? | Production note |
|----------|----------|----------------|---------|---------|-----------------|
| `VITE_API_URL` | No (recommended same-origin) | Dev: `http://localhost:3001/api`; Prod build: `/api` | API base URL used by frontend `ApiClient` | No | For single Vercel project, leave unset or set `/api`. For split domains, set full `https://.../api` and review CORS/cookies. |

**Never put `DATABASE_URL` or `SESSION_SECRET` in `VITE_*` vars.** Vite exposes `VITE_*` values to browser code.

## 3. Example Files (placeholders only)

- Root: `.env.example` (frontend)
- Backend: `server/.env.example` (backend)

Both files contain placeholders/comments only. Real values belong in local `.env` files (gitignored) or Vercel project env settings.

## 4. Recommended Vercel Setup (Same-Origin)

**Frontend**
- `VITE_API_URL` = *(unset)* or `/api`

**Backend**
- `DATABASE_URL` = Supabase connection string (secret)
- `SESSION_SECRET` = long random secret
- `FRONTEND_URL` = `https://<your-production-domain>` (recommended)
- `CORS_ORIGIN` = `https://<your-production-domain>` (recommended/explicit)
- `DB_POOL_MAX` = `1` (or leave unset on Vercel)

Optional tuning: `SESSION_MAX_AGE_MS`, `BCRYPT_COST`, rate limits, upload limits.

## 5. Security Rules

- Never commit `.env` / `.env.local` / real credentials.
- Never paste secrets into chat, logs, screenshots, or docs.
- Do not use production DB credentials for local experiments.
- Rotate `SESSION_SECRET` if exposed (all sessions invalidated).
- Prefer same-origin deployment because cookies are `HttpOnly` + `SameSite=Strict`.
- Cross-origin frontend/backend requires cookie/CORS redesign and verification (not default config).

## 6. Production Checklist

- [ ] `DATABASE_URL` set in Vercel (Supabase HOOD project, not ALIMODES)
- [ ] `SESSION_SECRET` set in Vercel (64+ chars random)
- [ ] `VITE_API_URL` unset or `/api` for same-origin deployment
- [ ] `FRONTEND_URL` / `CORS_ORIGIN` set to real production domain
- [ ] `DB_POOL_MAX` appropriate for serverless (default 1)
- [ ] No secrets stored in `VITE_*` variables
- [ ] No `.env` files committed
- [ ] Password reset email provider configured before production reliance (current dev logger only)
- [ ] Durable file storage configured before production reliance (current local disk is ephemeral)
