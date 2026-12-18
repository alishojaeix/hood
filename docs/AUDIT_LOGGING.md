# AUDIT LOGGING — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. OVERVIEW

Audit logging captures security-sensitive administrative actions in the `audit_logs` table. Every log entry records the actor, action, target entity, timestamp, IP address, and before/after values. Audit logs are append-only and cannot be modified through normal application operations.

---

## 2. AUDIT LOG TABLE

Table: `audit_logs`

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| actor_id | UUID | User who performed the action (nullable) |
| action | VARCHAR | Action identifier (e.g., `product.create`, `payment.verify`) |
| entity_type | VARCHAR | Type of entity affected (e.g., `product`, `order`, `payment`) |
| entity_id | UUID | ID of the affected entity |
| old_values | JSONB | Values before the change |
| new_values | JSONB | Values after the change |
| ip_address | VARCHAR | IP address of the actor |
| created_at | TIMESTAMP | When the action occurred |

Indexes: `actor_id`, `(entity_type, entity_id)`, `created_at`

---

## 3. LOGGED ACTIONS

| Action | Entity | Triggered By |
|--------|--------|--------------|
| `user.register` | user | Admin registration |
| `user.login` | user | Successful login |
| `user.login.failed` | user | Failed login attempt |
| `user.logout` | user | Logout |
| `user.password_reset` | user | Password reset confirmation |
| `product.create` | product | Product creation |
| `product.update` | product | Product update |
| `product.delete` | product | Product deletion |
| `order.update_status` | order | Order status change |
| `payment.verify` | payment | Payment verification |
| `payment.receipt.approve` | payment_receipt | Receipt approval |
| `payment.receipt.reject` | payment_receipt | Receipt rejection |
| `discount.create` | discount | Discount code creation |
| `discount.update` | discount | Discount code update |
| `discount.delete` | discount | Discount code deletion |
| `cms.update` | cms | CMS content update |

---

## 4. SECURITY PROPERTIES

| Property | Implementation |
|----------|---------------|
| Append-only | No update/delete endpoints for audit logs |
| Actor attribution | Every log entry references the authenticated user |
| IP address | Client IP recorded with each entry |
| Before/after values | JSONB snapshots of state changes |
| Tamper-evident | No application endpoint to modify entries |
| Access control | Audit log read restricted to admin roles |

---

## 5. ACCESS CONTROL

Audit log access is restricted to authenticated users with admin roles:
- `super_admin` — full access
- `administrator` — full access
- `editor` — read access
- `support` — read access

Audit log entries are written automatically by the application and cannot be modified through any API endpoint.

---

## 6. IMPLEMENTATION

### Audit Service (`server/services/auditService.ts`)

The `AuditService` class provides:
- `log(entry)` — writes an audit log entry (fail-safe, never breaks the application)
- `getAll(page, limit, filters)` — retrieves audit logs with pagination and filtering

### Audit Logger Middleware (`server/services/auditService.ts`)

The `auditLogger` middleware factory wraps route handlers to automatically capture:
- Actor ID from the session
- Entity ID from request parameters
- Old values (before handler execution)
- New values (from response body)

### Controller Integration

Audit logging is wired into key controllers:
- `authController` — register, login, logout, password reset
- `productController` — create, update, delete
- `paymentController` — verify payment, approve/reject receipt

---

## 7. LIMITATIONS

| Limitation | Mitigation |
|------------|------------|
| Audit logging is fail-safe | Logging errors are caught and ignored to avoid breaking the application |
| No real-time alerting | Not implemented; production should add log monitoring |
| No log export | Not implemented; production should add export capability |
| Sessions not revoked on password reset | User must log in again with new password |

---

## 8. PRODUCTION RECOMMENDATIONS

1. Export audit logs to a SIEM or log aggregation system
2. Set up alerts for suspicious actions (failed logins, privilege changes, payment modifications)
3. Retain audit logs for at least 1 year
4. Implement log integrity verification (hash chaining)
5. Add a dedicated audit log viewer in the admin panel
