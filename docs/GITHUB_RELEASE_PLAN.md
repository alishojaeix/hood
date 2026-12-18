# GITHUB RELEASE PLAN — HOOD

**Project:** HOOD  
**Target Repository:** https://github.com/alishojaeix/hood  
**Date:** 2026-12-18  
**Phase:** D — Release Strategy Evaluation / E — Release Preparation

---

## 1. Recommended Release Strategy

**Strategy C: HOOD published on a separate branch within the same repository**

- Push local `main` to a new remote branch: `hood-fullstack`
- Remote `main` remains unchanged (frontend-only ALIMODES prototype)
- Full-stack reconstruction available on `hood-fullstack` branch for review and PR

**Reasoning:** The local and remote repositories have unrelated Git histories (different root commits). A normal `git push origin main` would be rejected as non-fast-forward. Force-push is prohibited by safety rules. Pushing to a new branch preserves all remote history and requires no destructive operations.

---

## 2. Target Configuration

| Field | Value |
|-------|-------|
| Target repository | https://github.com/alishojaeix/hood.git |
| Target branch | `hood-fullstack` (new branch, not yet created on remote) |
| Source commit | `8411718` (local HEAD) |
| Commit ancestry | 12 commits: `a188ffd` → ... → `8411718` (linear, unrelated to remote) |
| Remote HEAD | `0c9ee6c` (2 commits, unrelated ancestry) |

---

## 3. Files to be Published

All files from local `main` commit `8411718`:

**Frontend (preserved from remote, enhanced):**
- `src/pages/site/*` (6 pages)
- `src/pages/admin/*` (11 pages)
- `src/components/*` (PublicLayout, AdminLayout, SafeImage)
- `src/context/StoreContext.tsx` (now API-integrated)
- `src/types.ts`, `src/utils/formatters.ts`
- `src/services/api.ts` (new — typed API client)
- `src/context/AuthContext.tsx` (new — authentication context)
- `src/components/ProtectedRoute.tsx` (new — RBAC route protection)
- `index.html`, `metadata.json`
- `public/assets/aistudio/`
- `design/` (16 HTML screenshots)

**Backend (new):**
- `server/` — Complete Express + TypeScript backend
- `server/migrations/` — 2 PostgreSQL migration files
- `server/.env.example` (placeholder values only)

**Tests (new):**
- `tests/` — 71 unit tests across 5 test files
- `vitest.config.ts`

**Documentation (new/updated):**
- `docs/` — 29 documentation files
- `package.json` (updated with backend deps and scripts)
- `tsconfig.json` (updated)
- `vite.config.ts` (updated)

---

## 4. Files That Remain Unchanged

| File | Reason |
|------|--------|
| `src/components/PublicLayout.tsx` | Preserved from remote, unchanged |
| `src/components/AdminLayout.tsx` | Preserved from remote, unchanged |
| `src/components/SafeImage.tsx` | Preserved from remote, unchanged |
| `src/types.ts` | Preserved from remote, unchanged |
| `src/utils/formatters.ts` | Preserved from remote, unchanged |
| `index.html` | Preserved from remote, unchanged |
| `metadata.json` | Preserved from remote, unchanged |
| `design/` | Preserved from remote, unchanged |
| `public/assets/aistudio/` | Preserved from remote, unchanged |

---

## 5. Files That Will Be Modified (vs remote)

| File | Change |
|------|--------|
| `package.json` | Added backend dependencies (express, pg, bcryptjs, etc.) and scripts |
| `tsconfig.json` | Updated for full-stack TypeScript |
| `vite.config.ts` | Updated build configuration |
| `src/App.tsx` | Added AuthProvider + ProtectedRoute integration |
| `src/context/StoreContext.tsx` | Integrated with API client (replaced localStorage-only persistence) |
| All `src/pages/site/*` | Updated to fetch from backend API |
| All `src/pages/admin/*` | Updated to fetch from backend API |

---

## 6. Secrets Verification

| Check | Result |
|-------|--------|
| `.env` files tracked | None (`.env*` is gitignored) |
| `.env.example` tracked | Yes (placeholder values only) |
| Secrets in source code | None found |
| Credentials in logs/reports | None exposed |

---

## 7. Pre-Release Verification (to be run)

| Check | Command | Expected Result |
|-------|---------|-----------------|
| TypeScript | `tsc --noEmit` | PASSES |
| Unit tests | `vitest run` | 71 passed, 0 failed |
| Frontend build | `vite build` | PASSES |
| Dependency audit | `npm audit --omit=dev` | 0 vulnerabilities |

---

## 8. Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Unrelated Git histories | HIGH | Pushing to new branch avoids history conflict |
| Remote `main` overwritten | NONE | Not pushing to `main`; pushing to new branch only |
| Secrets published | NONE | No secrets in any file |
| Build failure | LOW | Already verified passing |
| Test failure | LOW | Already verified passing (71/71) |

---

## 9. Release Commands (to be executed after user approval)

```bash
# Commit any remaining changes (4 modified docs from Phase 7)
git add docs/DATABASE_READINESS_REPORT.md docs/GIT_RELEASE_AUDIT.md docs/PRE_MIGRATION_CHECKLIST.md docs/PRODUCTION_BLOCKERS.md docs/GITHUB_REPOSITORY_AUDIT.md docs/GITHUB_RELEASE_PLAN.md docs/GITHUB_RELEASE_REPORT.md
git commit -m "docs: add GitHub repository audit and release planning documents"

# Push local main to new remote branch
git push origin main:hood-fullstack

# Verify
git ls-remote origin hood-fullstack
```

**Note:** The push command `git push origin main:hood-fullstack` pushes local `main` to remote `hood-fullstack` (a new branch). This does not modify remote `main` and does not require force-push.

---

## 10. Final Status

**READY FOR USER APPROVAL**

All technical preparations are complete. The release requires explicit user approval to:
1. Commit the remaining documentation files
2. Push local `main` to remote branch `hood-fullstack`

No force-push, no history rewrite, no remote `main` modification.
