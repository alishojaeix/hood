# AUTHENTICATION — HOOD

**Project:** HOOD  
**Date:** 2026-12-18 (updated for production-readiness audit)

## 1. Overview

HOOD uses JWT-based session tokens stored in an HttpOnly cookie (`sessionToken`) and also accepts `Authorization: Bearer <token>` for API clients. Admin/staff routes are protected by `authenticate` + role authorization middleware.

## 2. Endpoints (Actual)

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | `/api/auth/register` | Public | Rate-limited. Creates **editor** role only (server ignores requested role). |
| POST | `/api/auth/login` | Public | Rate-limited. Sets `sessionToken` cookie. |
| POST | `/api/auth/logout` | Public endpoint (clears cookie) | Returns success and clears cookie. |
| GET | `/api/auth/me` | `authenticate` | Returns current user. |
| POST | `/api/auth/password-reset/request` | Public | Rate-limited. Generic response to prevent email enumeration. |
| POST | `/api/auth/password-reset/confirm` | Public | Rate-limited. Validates token and sets new password. |

## 3. Request/Response Shapes (Actual)

### Register
Request:
```json
{ "email": "user@example.com", "password": "..." }
```
Notes:
- `role` is not accepted for privilege escalation; backend registers as `editor`.

Response (`201`):
```json
{ "data": { "user": { "id": "...", "email": "...", "role": "editor", "isActive": true } } }
```

### Login
Request:
```json
{ "email": "user@example.com", "password": "..." }
```
Response (`200`):
```json
{ "data": { "user": { "id": "...", "email": "...", "role": "...", "isActive": true } } }
```
Also sets `sessionToken` HttpOnly cookie.

### Me
Response (`200`):
```json
{ "data": { "user": { "id": "...", "email": "...", "role": "..." } } }
```

### Logout
Response (`200`):
```json
{ "data": { "message": "Logged out successfully" } }
```

### Password reset request
Request:
```json
{ "email": "user@example.com" }
```
Response (`200`, generic):
```json
{ "data": { "message": "If an account exists, a reset link has been sent" } }
```

### Password reset confirm
Request:
```json
{ "token": "...", "password": "new-password" }
```
Response (`200`):
```json
{ "data": { "message": "Password has been reset successfully" } }
```

## 4. Session Cookie (Actual)

- Cookie name: `sessionToken`
- `HttpOnly`: true
- `SameSite`: `Strict`
- `Secure`: true in production
- `Path`: `/`
- Max age: `SESSION_MAX_AGE_MS` (default 24h)

**Deployment note:** Same-origin Vercel deployment (`frontend + /api` same domain) is the supported path. Cross-origin deployments require cookie/CORS redesign.

## 5. Roles

| Role | Public registration | Typical access |
|------|---------------------|----------------|
| `super_admin` | No | Full admin access |
| `administrator` | No | Admin management access (per route middleware) |
| `editor` | Yes (default/forced) | Editor-level admin access |
| `support` | No | Support/read-limited admin access (per route middleware) |

## 6. Admin Bootstrap (Manual)

- No admin seed migration exists.
- No bootstrap endpoint exists.
- After migrations, first admin must be created manually in DB (approved action) with bcrypt-hashed password and `role='super_admin'`.
- Do not hardcode or share credentials.

## 7. Password Reset Delivery Limitation

- Current email service is `DevEmailService` (logs reset URL to server console).
- No SMTP/transactional provider is configured in code/env templates.
- Production password-reset flow is **not fully ready** until email delivery is implemented/configured.

## 8. Security Notes

- Passwords hashed with bcrypt.
- Reset tokens are single-use and time-limited (1 hour) with hashed storage.
- Auth endpoints are rate-limited.
- Do not log or expose `SESSION_SECRET`, `DATABASE_URL`, or reset tokens.
