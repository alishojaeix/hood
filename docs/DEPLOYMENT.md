# DEPLOYMENT — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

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
