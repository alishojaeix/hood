# AUTHENTICATION — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. AUTHENTICATION OVERVIEW

The ALIMODES application uses session-based authentication with JWT access tokens stored in HttpOnly, Secure, SameSite=Strict cookies. All admin API routes are protected by role-based authorization middleware.

---

## 2. AUTHENTICATION ENDPOINTS

| Method | Path | Description | Rate Limit |
|--------|------|-------------|------------|
| POST | `/api/auth/register` | Register new user (editor role only) | 5/15min |
| POST | `/api/auth/login` | Login, set session cookie | 5/15min |
| POST | `/api/auth/logout` | Clear session cookie | None |
| GET | `/api/auth/me` | Get current user | None |
| POST | `/api/auth/password-reset/request` | Request password reset | 5/15min |
| POST | `/api/auth/password-reset/confirm` | Confirm password reset | 5/15min |

---

## 3. LOGIN

**Request:**
```json
{ "email": "string", "password": "string" }
```

**Response:** `200`
```json
{ "data": { "user": { "id": "uuid", "email": "string", "role": "string" } } }
```

**Cookie:** `sessionToken` (HttpOnly, Secure in production, SameSite=Strict, 24h max-age)

**Failure:** `401` — Generic "Invalid credentials" (never reveals whether email exists)

---

## 4. REGISTRATION

**Request:**
```json
{ "email": "string", "password": "string", "role?: "editor" }
```

**Constraints:**
- Public registration can only create `editor` accounts
- Cannot create `super_admin` or `administrator` via public registration
- First `super_admin` must be bootstrapped securely (see Section 7)

**Response:** `201` — Same as login response

---

## 5. PASSWORD RESET

### Step 1: Request Reset

**Request:**
```json
{ "email": "string" }
```

**Response:** `200`
```json
{ "message": "If an account exists, a reset link has been sent" }
```

**Security:** Always returns success regardless of whether email exists (prevents email enumeration).

**Process:**
1. Look up user by email
2. If user exists, generate secure random reset token
3. Store token hash (SHA-256) with 1-hour expiration
4. Invalidate any previous unused tokens for this user
5. Send reset link via email provider
6. Return generic success message

### Step 2: Confirm Reset

**Request:**
```json
{ "token": "string", "password": "string" }
```

**Response:** `200`
```json
{ "message": "Password has been reset successfully" }
```

**Security:**
- Token is single-use (marked as used after successful reset)
- Token expires after 1 hour
- Password is hashed with bcrypt (cost 12)
- All existing sessions are NOT automatically revoked (user must log in again with new password)

---

## 6. SESSION MANAGEMENT

| Property | Value |
|----------|-------|
| Token type | JWT access token |
| Storage | HttpOnly cookie (`sessionToken`) |
| Cookie attributes | Secure (production), SameSite=Strict |
| Expiration | 24 hours |
| Revocation | Cookie cleared on logout |
| Session table | `sessions` (for future server-side revocation) |

---

## 7. ROLE-BASED ACCESS CONTROL

| Role | Can Register Publicly | Permissions |
|------|----------------------|-------------|
| `super_admin` | No | Full access including user management |
| `administrator` | No | Products, orders, customers, discounts, CMS, payment settings |
| `editor` | Yes | Products, categories, CMS content |
| `support` | No | View orders, customers, inquiries (no writes) |

---

## 8. SUPER_ADMIN BOOTSTRAP

The first `super_admin` account must be created through a secure bootstrap procedure:

1. Start the backend with no users in the database
2. Access a protected bootstrap endpoint (or direct database insertion)
3. Create the first `super_admin` with a strong password
4. The `super_admin` can then create additional admin accounts via the API

**Never hardcode default production passwords.**

---

## 9. EMAIL PROVIDER

### Development
In development, the `DevEmailService` logs reset tokens to the console instead of sending email:
```
[DEV EMAIL] Password reset for user@example.com
[DEV EMAIL] Reset URL: http://localhost:3000/reset-password?token=abc123
```

### Production
Configure a production email provider (SMTP, SendGrid, AWS SES, etc.) by implementing the `EmailService` interface in `server/services/emailService.ts`.

**Required environment variables for production email:**
- SMTP host, port, credentials
- From address
- Or API key for transactional email service

---

## 10. SECURITY MEASURES

| Measure | Implementation |
|---------|---------------|
| Password hashing | bcrypt with cost factor 12 |
| Token storage | SHA-256 hash (never plain text) |
| Token expiration | 1 hour |
| Token usage | Single-use |
| Email enumeration | Generic responses (never reveal if email exists) |
| Rate limiting | 5 attempts per 15 minutes on reset endpoints |
| Cookie security | HttpOnly, Secure, SameSite=Strict |

---

## 11. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| No email provider credentials | DevEmailService logs to console; production needs SMTP/SES config |
| No super_admin bootstrap | First super_admin must be created via secure procedure |
