# HOOD INFRASTRUCTURE — Supabase + Vercel Production Setup

**Project:** HOOD  
**GitHub:** https://github.com/alishojaeix/hood  
**Branch:** `main` (local working copy currently has uncommitted/untracked changes)  
**Date:** 2026-12-18 (production-readiness audit)

---

## 1. Project Identity

HOOD is an independent application (not ALIMODES). No shared DB/credentials/storage/domains.

- Repo: `https://github.com/alishojaeix/hood`
- Frontend: React + TypeScript + Vite
- Backend: Node.js + Express + TypeScript (exported via `api/index.ts` for Vercel serverless)
- Database target: Supabase PostgreSQL (`hood-production` in HOOD org)
- Hosting target: Vercel (single project, same-origin `/api`)

---

## 2. Infrastructure Components (Actual Status)

| Component | Provider | Purpose | Status |
|-----------|----------|---------|--------|
| Source Code | GitHub (`alishojaeix/hood`) | Version control | PASS (remote configured) |
| Local Git sync | Git | Safe deployment baseline | **PENDING/FAIL** (local `main` behind `origin/main`; local uncommitted/untracked work; no upstream tracking) |
| Supabase Organization | Supabase (`HOOD`) | DB/project isolation | PENDING (manual confirmation) |
| Database | Supabase PostgreSQL (`hood-production`) | Persistent data | PENDING (not provisioned/connected in audit) |
| Vercel project | Vercel (`hood`) | Frontend + API hosting | PENDING (no local `.vercel` linkage found) |
| Vercel config (repo) | `vercel.json` | SPA + API rewrites | PASS (modern rewrites present) |
| File storage | Local disk / Supabase Storage (future) | Product images / receipts | **NOT PROD-READY** (local disk only; ephemeral on Vercel) |
| Email provider | Dev console logger | Password reset delivery | **NOT PROD-READY** (DevEmailService only) |

---

## 3. Actual Runtime/Deployment Shape

- `vercel.json` rewrites `/api/(.*)` -> `/api` and serves SPA via `/(.*)` -> `/index.html`.
- `api/index.ts` exports the Express app (`createApp()` from `server/index.ts`) for Vercel.
- `server/index.ts` exposes health checks at `/health` and `/api/health`.
- `server/config/index.ts` requires `DATABASE_URL` and `SESSION_SECRET` at startup.
- `server/utils/db.ts` enables SSL for Supabase/production/Vercel scenarios and defaults DB pool max to `1` on Vercel.

---

## 4. Environment Separation

| Environment | Frontend | Backend/API | Database |
|-------------|----------|-------------|----------|
| Development | `http://localhost:3000` (Vite) | `http://localhost:3001` (`npm run server:dev`) | Local Postgres or dev Supabase |
| Preview | Vercel preview URL | Same-origin `/api` on Vercel preview | Supabase preview/prod-equivalent (user choice) |
| Production | Vercel production URL | Same-origin `/api` on Vercel production | Supabase `hood-production` |

**Rule:** HOOD must never reuse ALIMODES Supabase/Vercel/credentials/storage.

---

## 5. Verification Status (This Audit)

- `npm test`: PASS (5 files, 71 tests)
- `npx tsc --noEmit`: PASS
- `npm run build`: PASS
- Vercel live deployment: NOT VERIFIED (no linkage/credentials)
- Supabase connectivity/migrations on production: NOT VERIFIED (no credentials/approval)

---

## 6. Known Limitations / Blockers

| Limitation | Impact | Required action |
|------------|--------|-----------------|
| Local git not synced/clean for release | Risk of deploying wrong state or losing work | User decides commit/sync strategy; no force-push/reset |
| No Vercel project linked | Cannot deploy/inspect production env from repo alone | Create/link Vercel project `hood` to GitHub repo |
| No Supabase prod DB configured | Backend cannot run in production | Create `hood-production`, set `DATABASE_URL` |
| Migrations not executed | No schema/data tables in production DB | Run after explicit approval + DB identity check |
| No admin bootstrap/seed | Cannot log into admin after fresh DB | Manual SQL bootstrap (bcrypt hash) |
| Ephemeral uploads on Vercel | Product images/receipts not durable | Integrate Supabase Storage/S3 and update upload routes |
| Receipt upload is admin/staff-only API | Public checkout cannot attach receipt via backend | Product/backend redesign if needed |
| Password reset email is console-only | Users won't receive reset emails | Configure SMTP/transactional provider |
| Cross-origin cookie/CORS not hardened for split domains | Auth may fail if frontend/backend separated | Keep same-origin `/api` or implement cross-site cookie strategy |

---

## 7. Next Steps (Manual)

1. Decide git sync/commit plan for existing local work (no destructive actions).
2. Create/link Vercel project and configure env vars.
3. Create Supabase `hood-production` and set `DATABASE_URL`.
4. Approve and run migrations, then verify `/api/health`.
5. Manually bootstrap first admin user.
6. Implement durable storage + email provider before claiming those flows production-ready.
