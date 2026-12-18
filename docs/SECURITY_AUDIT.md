# SECURITY AUDIT — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17  
**Auditor:** Kilo (Application Security Engineer)  
**Scope:** Frontend React SPA (no backend present)

---

## 1. EXECUTIVE SUMMARY

The ALIMODES application has **no backend, no authentication, no authorization, and no server-side validation**. All data persists exclusively in browser localStorage. Every security control that should exist on a server is absent. The application is **not secure** for any production use involving customer data, payments, or administrative functions.

**Overall Risk Level: CRITICAL**

---

## 2. SECURITY FINDINGS

### S1 — No Authentication or Authorization (CRITICAL)

**Location:** `src/App.tsx`, `src/pages/admin/*`, `src/context/StoreContext.tsx`

**Description:** The admin panel is completely open. There is no login, no session, no role-based access control, and no authorization check on any admin route. Any user who navigates to `/admin-dashboard` or any admin page has full access to all administrative functions including product management, order approval, customer data, CMS content, and payment settings.

**Impact:** Complete compromise of administrative functionality. Attacker can modify products, prices, orders, customer data, and CMS content without any authentication.

**Remediation:** Implement server-side authentication with session management, role-based access control, and middleware protection on all admin API routes.

---

### S2 — Client-Side Only Data Persistence (CRITICAL)

**Location:** `src/context/StoreContext.tsx` (lines 102-194)

**Description:** All application data (products, orders, customers, CMS, discounts, payment settings, inquiries, cart) is stored exclusively in browser `localStorage` under key `alimodes_app_state_v2`. There is no server, no database, and no API. Any user with browser access can read, modify, or delete all application data by editing localStorage.

**Impact:** Total data integrity compromise. No server-side authority exists to validate or reject changes.

**Remediation:** Migrate all data to a server-side database (PostgreSQL). localStorage may be used only for non-sensitive client preferences or temporary cart convenience, with server validation of final data.

---

### S3 — Client-Side Price Calculation (CRITICAL)

**Location:** `src/pages/site/SiteCheckout.tsx` (lines 89-90, 170-194)

**Description:** All price calculations (subtotal, discounts, final amount) are performed entirely in the browser. The `finalAmount` is computed from client-controlled state (`detailedCart`, `promoDiscountAmount`) and sent to `createOrder()` as a local state mutation. There is no server-side recalculation or validation of order totals.

**Impact:** An attacker can use browser DevTools to modify the final amount to any value (including zero) and create an order at that price. The server would have no way to detect the tampering because no server exists.

**Remediation:** All price calculations must be performed server-side. The server must look up product prices from the database, compute totals independently, and reject any client-submitted amount that does not match.

---

### S4 — Predictable Order IDs (CRITICAL)

**Location:** `src/pages/site/SiteCheckout.tsx` (line 159)

**Description:** Order IDs are generated client-side using `Math.floor(1086 + Math.random() * 900)`, producing IDs like `#ALM-1086` through `#ALM-1985`. This range is small, predictable, and has no uniqueness guarantee across clients or sessions.

**Impact:** Order ID collision, order spoofing, and enumeration attacks. An attacker can guess order IDs and potentially access or modify other customers' orders.

**Remediation:** Generate order server-side using UUIDs or cryptographically secure random identifiers with database uniqueness constraints.

---

### S5 — Sensitive Data in localStorage (HIGH)

**Location:** `src/data/seedData.ts`, `src/context/StoreContext.tsx`

**Description:** Customer data (names, phone numbers, email addresses, addresses), order data, payment card numbers (`destinationCard`), and payment settings (bank account details) are stored in localStorage. The seed data includes real-looking card numbers and customer information.

**Impact:** Exposure of PII and financial data. localStorage is accessible by any JavaScript running on the page (XSS risk) and can be inspected/modified by the user.

**Remediation:** Never store PII or financial data in localStorage. Store in encrypted database with field-level encryption for sensitive fields. Remove hardcoded card numbers from seed data.

---

### S6 — Image Uploads as Base64 in localStorage (HIGH)

**Location:** `src/pages/site/SiteCheckout.tsx` (lines 127-138), `src/pages/admin/AdminProductEditor.tsx` (lines 224-234)

**Description:** Image uploads use `FileReader.readAsDataURL()` to convert images to Base64 data URLs, which are then stored in React state and synced to localStorage. There is no file type validation beyond the HTML `accept` attribute, no file size limit, and no actual file storage.

**Impact:** Denial of service via large Base64 strings in localStorage (quota exhaustion). Potential for malicious file content disguised as images. No server-side validation of file type or content.

**Remediation:** Implement server-side file upload with type validation, size limits (5 MB max), randomized storage keys, virus scanning where possible, and storage outside web root or in private object storage.

---

### S7 — No CSRF Protection (HIGH)

**Location:** N/A (no backend)

**Description:** No Cross-Site Request Forgery protection exists because there is no backend. When an API is added, all state-changing operations (create order, update product, change settings) will be vulnerable to CSRF attacks unless protected.

**Impact:** Attacker can forge requests on behalf of authenticated users if cookies are used for auth without SameSite protection.

**Remediation:** Implement SameSite=Strict cookies and/or double-submit CSRF tokens for all state-changing operations.

---

### S8 — No Rate Limiting (HIGH)

**Location:** N/A (no backend)

**Description:** No rate limiting exists on any operation. Login, checkout, order creation, and all other actions can be called unlimited times.

**Impact:** Brute-force attacks on authentication, denial of service via mass order creation, inventory exhaustion.

**Remediation:** Implement rate limiting on all API endpoints, especially auth (5 attempts/15min) and checkout (reasonable limits per IP/user).

---

### S9 — No Input Validation (MEDIUM)

**Location:** All form components across `src/pages/site/` and `src/pages/admin/`

**Description:** Input validation relies solely on HTML5 attributes (`type="email"`, `required`, `min`, `max`). No server-side validation exists. No sanitization of user input before display.

**Impact:** XSS via stored content (CMS fields, product descriptions, customer notes), invalid data submission, injection attacks when backend is added.

**Remediation:** Implement server-side validation on all API endpoints. Sanitize all user-generated content before rendering. Use parameterized queries to prevent SQL injection.

---

### S10 — No Security Headers (MEDIUM)

**Location:** `vite.config.ts`, `index.html`

**Description:** No Content Security Policy, no X-Frame-Options, no X-Content-Type-Options, no Referrer-Policy headers configured.

**Impact:** Increased risk of XSS, clickjacking, and MIME-type sniffing attacks.

**Remediation:** Add security headers via server middleware or Vite config for production builds.

---

### S11 — No Audit Logging (MEDIUM)

**Location:** N/A (no backend)

**Description:** No audit trail exists for any administrative action. Product deletions, order approvals, CMS changes, and settings modifications are not logged.

**Impact:** No accountability for administrative actions. Cannot detect or investigate unauthorized changes.

**Remediation:** Implement audit logging table recording actor, action, entity, old/new values, timestamp, and IP address.

---

### S12 — No Session Management (MEDIUM)

**Location:** N/A (no backend)

**Description:** No login, no session tokens, no session expiration, no session revocation. The "logout" button in `AdminLayout.tsx` only shows a toast and navigates home.

**Impact:** Once an attacker gains access to the admin panel, there is no way to revoke their access except by clearing localStorage.

**Remediation:** Implement server-side sessions with HttpOnly Secure SameSite cookies, expiration, and revocation capability.

---

### S13 — Hardcoded Credentials and Contact Info (MEDIUM)

**Location:** `src/data/seedData.ts`

**Description:** Seed data contains hardcoded values:
- Telegram support: `@Alishojaeix`
- Card number: `6037 9974 3498 8953`
- Account holder: `علی شجاعی`
- Bank: `بانک ملی ایران`
- Email: `alishojaei898@gmail.com`
- Phone numbers for customers

**Impact:** Exposure of real contact information and financial details in client-side code. These values are shipped to every user of the application.

**Remediation:** Remove hardcoded credentials from source code. Move to server-side configuration via environment variables. Use placeholder/test data only in development seed files.

---

### S14 — No Dependency Lockfile (MEDIUM)

**Location:** Repository root

**Description:** No `package-lock.json` exists. Dependency versions are not pinned, allowing non-deterministic installs and potential supply chain attacks.

**Impact:** Unpredictable builds, potential for malicious dependency versions to be installed.

**Remediation:** Generate and commit `package-lock.json`. Run `npm audit` regularly.

---

### S15 — No Git Repository (LOW)

**Location:** Repository root

**Description:** No `.git` directory exists. No version control, no history, no ability to rollback changes.

**Impact:** Cannot track changes, cannot audit who made what change, cannot recover from mistakes.

**Remediation:** Initialize git repository and commit current state as baseline.

---

## 3. SEVERITY SUMMARY

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 4 | S1, S2, S3, S4 |
| HIGH | 3 | S5, S6, S7 |
| MEDIUM | 4 | S8, S9, S10, S11 |
| LOW | 3 | S12, S13, S14 |

---

## 4. REMEDIATION PRIORITY

| Priority | Finding | Required Action |
|----------|---------|----------------|
| P0 | S1 | Add authentication + authorization |
| P0 | S2 | Add backend + database |
| P0 | S3 | Server-side price calculation |
| P0 | S4 | Server-generated order IDs |
| P1 | S5 | Remove PII from localStorage, encrypt sensitive fields |
| P1 | S6 | Server-side file upload with validation |
| P1 | S7 | CSRF protection |
| P1 | S8 | Rate limiting |
| P2 | S9 | Input validation + output encoding |
| P2 | S10 | Security headers |
| P2 | S11 | Audit logging |
| P3 | S12 | Session management |
| P3 | S13 | Remove hardcoded credentials |
| P3 | S14 | Generate lockfile |
| P3 | S15 | Initialize git |

---

## 5. SECURITY BOUNDARY (TARGET)

```
┌─────────────────────────────────────────────────────────────────┐
│                    CLIENT SIDE (UNTRUSTED)                      │
│  • Browser localStorage: non-sensitive preferences only          │
│  • No secrets, no API keys, no credentials                       │
│  • No price or order data trust                                  │
│  • All user input treated as potentially malicious              │
└─────────────────────────────────────────────────────────────────┘
                            │ HTTPS
┌─────────────────────────────────────────────────────────────────┐
│                    SERVER SIDE (TRUSTED)                        │
│  • All authentication and authorization                          │
│  • All business logic (price calculation, order validation)     │
│  • All data persistence (PostgreSQL)                            │
│  • All file storage (private bucket, signed URLs)               │
│  • All payment verification                                      │
│  • All audit logging                                            │
└─────────────────────────────────────────────────────────────────┘
```

**Rule:** The server is the sole authority for all security decisions. The client is a presentation layer only.

---

## 6. ADDITIONAL SECURITY CONSIDERATIONS

### When Adding a Backend

1. **SQL Injection:** Use parameterized queries exclusively (via `pg` library). Never concatenate user input into SQL strings.
2. **XSS:** Sanitize all user-generated content (CMS fields, product descriptions, customer names) before rendering. Use React's automatic escaping but validate on server too.
3. **File Uploads:** Store outside web root. Validate MIME type by file content (magic bytes), not just extension. Limit file size. Use randomized filenames.
4. **Payment Callbacks:** Verify webhook signatures from payment provider. Never trust client-reported payment status.
5. **Environment Variables:** Never commit `.env` to git. Use `.env.example` with placeholder values only.
6. **Dependency Scanning:** Run `npm audit` regularly. Keep dependencies updated.

### Production Secrets

The following must be configured via environment variables, never in code:
- Database connection string
- Session secret
- bcrypt cost factor
- Payment provider API keys (when available)
- File storage credentials
- Encryption keys for sensitive fields
