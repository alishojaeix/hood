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

---

## 13. SEPARATE FRONTEND / BACKEND DEPLOYMENT

The frontend and backend **must be deployed separately**:

| Service | Hosting | Build Output | Entry Point |
|---------|---------|-------------|-------------|
| Frontend | Vercel (static) | `dist/` | `dist/index.html` |
| Backend | Persistent Node.js (provider TBD) | `server/index.ts` | `npm run server:dev` |

**Reason:** The backend is a long-running Express process. Vercel serverless functions do not support persistent Express processes without architectural changes. The frontend is a static Vite build suitable for Vercel.

**Do not** deploy the Express backend as a Vercel serverless function without adapting the architecture (converting `server/index.ts` to individual `/api/*` serverless handlers).

---

## 14. SUPABASE CONNECTION STRATEGY

Supabase offers three connection options. The Express backend uses `pg` (node-postgres).

| Option | Port | Pooling Type | Compatible with `pg` | Recommendation |
|--------|------|-------------|---------------------|----------------|
| Direct Connection | 5432 | None | ✓ Yes | **Recommended** for persistent backend |
| Session Pooler | 5432 | Session-level | ✓ Yes | Recommended alternative |
| Transaction Pooler | 6543 | Transaction-level | ⚠️ Caution | **Not recommended** — `pg` may use prepared statements, which are incompatible with transaction pooling |

### Why Avoid Transaction Pooler

The `pg` library may internally use prepared statements for parameterized queries (`pool.query(text, params)`). Supabase Transaction Pooler does not support prepared statements across transactions, which can cause "prepared statement already exists" errors.

**Use Direct Connection or Session Pooler** for the persistent Express backend.

### Connection Configuration

```env
DATABASE_URL="postgresql://postgres.<ref>:<password>@<host>:5432/postgres?sslmode=require"
DATABASE_SSL="true"
DATABASE_POOL_MAX="20"
DATABASE_CONNECTION_TIMEOUT="5000"
```

---

## 15. VERCEL FRONTEND CONFIGURATION

| Setting | Value |
|---------|-------|
| Build command | `npm run build` |
| Output directory | `dist` |
| Root directory | `/` (project root) |
| Framework preset | Vite |
| Environment variables | `VITE_API_BASE_URL` (backend production URL) |

**Important:** Never place database credentials (`DATABASE_URL`, `SESSION_SECRET`) in frontend environment variables. Frontend environment variables are exposed to the browser.

---

## 16. BACKEND HOSTING REQUIREMENTS

The backend hosting provider (not yet selected) must support:

| Requirement | Detail |
|-------------|--------|
| Persistent Node.js runtime | Long-running Express process |
| Start command | `npm run server:dev` (dev) or `node dist/server.js` (prod) |
| Port configuration | Configurable via `PORT` env var |
| Health check endpoint | `GET /health` |
| Database connectivity | Outbound PostgreSQL connection to Supabase |
| CORS configuration | `CORS_ORIGIN` set to frontend production URL |
| SSL / HTTPS | Terminated at load balancer or handled by backend |
| Logging | stdout/stderr (platform captures) |
| Graceful shutdown | SIGTERM/SIGINT handlers (implemented in `server/index.ts`) |

**Not yet selected.** User must choose a provider (Railway, Render, VPS, Fly.io, etc.).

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
- `VITE_API_BASE_URL` — Backend API URL only

**Rule:** `DATABASE_URL` and `SESSION_SECRET` must never appear in `VITE_*` prefixed variables.

