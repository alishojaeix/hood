# ENVIRONMENT VARIABLES — HOOD

**Project:** HOOD  
**Date:** 2026-12-18 (updated for production-readiness audit)

This file is a quick reference. The detailed source-of-truth doc is `docs/HOOD_ENVIRONMENT_VARIABLES.md`.

## Backend (required)

- `DATABASE_URL` — PostgreSQL/Supabase connection string (**secret**)
- `SESSION_SECRET` — JWT/session signing secret (**secret**)

## Backend (common optional)

- `PORT` (default `3001`)
- `NODE_ENV` (`development`/`production`; Vercel sets production)
- `SESSION_MAX_AGE_MS` (default `86400000`)
- `BCRYPT_COST` (default `12`)
- `CORS_ORIGIN` (dev default `http://localhost:3000`; prod can use explicit domain or Vercel URL fallback)
- `FRONTEND_URL` (used for reset links; same recommendation as CORS origin)
- `UPLOAD_MAX_SIZE_MB` (default `5`)
- `UPLOAD_DIR` (local default `./server/uploads`; Vercel default `/tmp/hood-uploads`, ephemeral)
- `DB_POOL_MAX` (Vercel default `1`, otherwise `5`)
- `RATE_LIMIT_WINDOW_MS` (default `900000`)
- `RATE_LIMIT_MAX` (default `100`)
- `AUTH_RATE_LIMIT_MAX` (default `5`)

## Frontend

- `VITE_API_URL` (optional). Dev default `http://localhost:3001/api`; production defaults to `/api` when unset. For Vercel same-origin deployment, leave unset or set `/api`.

## Security rules

- Never commit `.env` files or secrets.
- Never put `DATABASE_URL` / `SESSION_SECRET` in `VITE_*` variables.
- Configure real secrets only in Vercel/local env files.
