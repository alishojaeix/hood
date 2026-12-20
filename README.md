# HOOD

HOOD is a React + Vite storefront/admin app with an Express + PostgreSQL backend (serverless-compatible on Vercel). This repo is independent from ALIMODES.

## Local Development

**Prerequisites:** Node.js 20+ and a PostgreSQL database.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create local env files (do not commit secrets):
   - Copy `.env.example` to `.env.local` for the frontend.
   - Copy `server/.env.example` to `server/.env` for the backend.
3. Set required backend values in `server/.env`:
   - `DATABASE_URL` (PostgreSQL connection string)
   - `SESSION_SECRET` (long random secret; generate locally, e.g. `openssl rand -base64 64`)
4. Run migrations against the target database only after confirming the DB is the correct HOOD database and after explicit approval for non-local environments:
   ```bash
   npm run db:migrate:status
   npm run db:migrate
   ```
5. Start backend and frontend:
   ```bash
   npm run server:dev
   npm run dev
   ```

Frontend dev server: `http://localhost:3000`  
Backend dev server: `http://localhost:3001` (`/api/health`)

## Production (GitHub -> Vercel -> Supabase)

- Production URL: **https://hood-gilt.vercel.app** (Vercel alias of the `alishojaeixs-projects/hood` project, `main` branch).
- Admin panel: https://hood-gilt.vercel.app/login (dashboard at `/admin`).
- API health check: https://hood-gilt.vercel.app/api/health.
- Recommended deployment is a single Vercel project: Vite frontend + Express API function (`api/index.ts`) with same-origin `/api` rewrites (see `vercel.json`).
- Configure required env vars in Vercel Project Settings (never in source): `DATABASE_URL`, `SESSION_SECRET`, and production URLs as needed.
- Do not put database credentials or `SESSION_SECRET` in `VITE_*` variables.
- Run production migrations manually/explicitly after approval and backup checks.
- Known production limitations: local disk uploads are ephemeral on Vercel (`/tmp`), password reset email uses console dev logging, and there is no admin bootstrap/seed endpoint (manual DB bootstrap required).

See:
- `docs/HOOD_PRODUCTION_DEPLOYMENT.md`
- `docs/HOOD_ENVIRONMENT_VARIABLES.md`
- `docs/HOOD_DATABASE_SETUP.md`
- `docs/HOOD_SECURITY_READINESS.md`
