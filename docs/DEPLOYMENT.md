# DEPLOYMENT — HOOD

**Project:** HOOD  
**Date:** 2026-12-18 (updated with Vercel serverless deployment audit notes)

> **Important (current repo state):** This repo is now configured for a **single Vercel project** deployment (Vite frontend + Express serverless function at `api/index.ts`) using `vercel.json` rewrites (`/api/*` -> `/api`, SPA fallback to `/index.html`). Some older sections below were historical; use `docs/HOOD_PRODUCTION_DEPLOYMENT.md` as the source of truth for current deployment steps.

---

## 1. DEPLOYMENT ARCHITECTURE

The ALIMODES application consists of two services:

1. **Frontend** (React + Vite) — static site served on port 3000
2. **Backend** (Express + TypeScript) — API server on port 3001

Both services connect to a PostgreSQL database. File uploads are stored locally (development) or in object storage (production).

---

## 2. DEPLOYMENT OPTIONS

### Option A: Persistent Node.js Hosting (Recommended)

Platforms: Railway, Render, Fly.io, VPS, Docker

- Run frontend build: `npm run build`
- Run backend: `npm run server:dev` (or `npm run build` + `node dist/server.js`)
- PostgreSQL: External managed service (Neon, Supabase, RDS)
- File storage: Local disk (single instance) or S3-compatible (multiple instances)

### Option B: Serverless (Vercel)

- Frontend: Vercel static hosting
- Backend: Vercel serverless functions (`/api/*` routes)
- **Limitation:** Express server must be adapted to serverless functions
- **Not recommended** without architectural changes

### Option C: Docker

- Build Docker image with both frontend and backend
- Run with `docker-compose`
- PostgreSQL as separate service

---

## 3. BUILD COMMANDS

```bash
# Install dependencies
npm install --legacy-peer-deps

# TypeScript check
npm run lint

# Frontend production build
npm run build

# Backend start (development)
npm run server:dev

# Database migration
npm run db:migrate
```

---

## 4. START COMMANDS

```bash
# Development (frontend + backend)
npm run dev          # Frontend on port 3000
npm run server:dev   # Backend on port 3001

# Production
npm run build        # Build frontend
# Then serve dist/ and start backend separately
```

---

## 5. HEALTH CHECK

Endpoint: `GET /health`

Response:
```json
{
  "status": "ok",
  "timestamp": "2026-12-17T...Z",
  "database": "connected",
  "migrations": [...]
}
```

---

## 6. GRACEFUL SHUTDOWN

The backend handles `SIGTERM` and `SIGINT` signals:
1. Stops accepting new connections
2. Closes database pool
3. Exits with code 0

---

## 7. CORS CONFIGURATION

Backend CORS is configured via `CORS_ORIGIN` environment variable. Set this to your frontend production URL.

```env
CORS_ORIGIN=https://your-frontend-domain.com
```

---

## 8. COOKIE CONFIGURATION

Session cookies are configured with:
- `HttpOnly` — JavaScript cannot access
- `Secure` — HTTPS only (production)
- `SameSite=Strict` — CSRF protection
- `maxAge` — 24 hours (configurable via `SESSION_MAX_AGE_MS`)

---

## 9. HTTPS REQUIREMENTS

- Production must use HTTPS
- `SESSION_SECRET` must be set to a strong random value
- `DATABASE_URL` should use SSL (`sslmode=require`)

---

## 10. RATE LIMITING CONFIGURATION

| Variable | Default | Description |
|----------|---------|-------------|
| `RATE_LIMIT_WINDOW_MS` | 900000 | 15 minutes |
| `RATE_LIMIT_MAX` | 100 | Requests per window |
| `AUTH_RATE_LIMIT_MAX` | 5 | Auth attempts per window |

---

## 11. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| No hosting platform selected | Choose deployment target (Railway, Render, VPS, etc.) |
| No database provisioned | Create PostgreSQL instance, obtain `DATABASE_URL` |
| No production secrets | Generate `SESSION_SECRET`, configure provider credentials |

---

## 12. ROLLBACK STRATEGY

1. Revert application code to previous commit
2. Run `git checkout <previous-commit>`
3. Rebuild and redeploy
4. Database migrations are forward-only; do not rollback migrations

---

## 13. DEPLOYMENT MODEL (CURRENT)

Current repo supports a **single Vercel project** deployment:

| Service | Hosting | Build Output / Entry | Notes |
|---------|---------|----------------------|-------|
| Frontend | Vercel static build | `dist/` | Vite SPA |
| Backend API | Vercel serverless function | `api/index.ts` (exports Express app from `server/index.ts`) | Same-origin `/api/*` rewrites via `vercel.json` |

**Notes:**
- Local dev still uses `npm run server:dev` (long-running Express process).
- On Vercel, do not use `app.listen()`; `api/index.ts` exports the app.
- Health endpoint: `/api/health` (and `/health` in direct server mode).
- File uploads on local disk are ephemeral on Vercel; durable object storage is still required for production file handling.

---

## 14. SUPABASE CONNECTION STRATEGY

Supabase offers multiple connection options. HOOD uses `pg` and also runs on Vercel serverless.

| Use case | Recommended option | Reason |
|----------|--------------------|--------|
| Vercel serverless runtime | Transaction pooler (pgBouncer) | Better for short-lived serverless invocations; keep `DB_POOL_MAX` low (default 1 on Vercel) |
| Migrations / schema changes | Direct connection (preferred) or session pooler | Safer for admin/migration workflows |
| Local persistent dev server | Direct or session pooler | Simple for long-running process |

**Note:** If using transaction pooler, validate `pg` prepared-statement behavior in your exact Supabase mode. For HOOD's current simple query usage, transaction pooler is the practical runtime choice on Vercel; migrations should still use direct/session.

### Connection Configuration

```env
DATABASE_URL="postgresql://postgres.<ref>:<password>@<host>:5432/postgres?sslmode=require"
DATABASE_SSL="true"
DATABASE_POOL_MAX="20"
DATABASE_CONNECTION_TIMEOUT="5000"
```

---

## 15. VERCEL CONFIGURATION (CURRENT)

| Setting | Value |
|---------|-------|
| Build command | `npm run build` |
| Output directory | `dist` |
| Root directory | `/` (project root) |
| Framework preset | Vite |
| API rewrite | `/api/(.*)` -> `/api` (see `vercel.json`) |
| SPA rewrite | `/(.*)` -> `/index.html` |

Frontend env var: `VITE_API_URL` (optional). For same-origin Vercel deployment, leave unset or set `/api`. Never place `DATABASE_URL` or `SESSION_SECRET` in frontend env vars.

---

## 16. BACKEND HOSTING REQUIREMENTS (CURRENT)

For the current single-Vercel setup:
- Backend runs as Vercel serverless function via `api/index.ts`
- Health check: `GET /api/health`
- Required env vars: `DATABASE_URL`, `SESSION_SECRET` (plus optional vars in `server/.env.example`)
- `CORS_ORIGIN` / `FRONTEND_URL` should match production domain (or be left to same-origin defaults where safe)
- File uploads to local disk are ephemeral on Vercel (needs object storage for production durability)

---

## 17. ENVIRONMENT VARIABLE SEPARATION

### Backend (server-side only — never expose to browser)
- `DATABASE_URL` — Supabase connection string
- `SESSION_SECRET` — JWT signing secret
- `SECRET_KEY` variants
- All payment provider credentials
- All email provider credentials
- All object storage credentials

### Frontend (browser-safe)
- `VITE_API_URL` — Backend API URL/path only (optional; same-origin `/api` default in production)

**Rule:** `DATABASE_URL` and `SESSION_SECRET` must never appear in `VITE_*` prefixed variables.

