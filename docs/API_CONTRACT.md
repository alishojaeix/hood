# API CONTRACT — HOOD

**Project:** HOOD  
**Base URL (local dev):** `http://localhost:3001/api`  
**Base URL (Vercel production, recommended):** same-origin `/api`  
**Protocol:** HTTPS in production  
**Content-Type:** `application/json` (except multipart uploads)  
**Auth:** HttpOnly cookie (`sessionToken`) and/or `Authorization: Bearer <token>`  
**Date:** 2026-12-18 (updated during production-readiness audit; verify against code before client generation)

---

## 1. RESPONSE FORMAT

### Success
```json
{
  "data": <any>,
  "message": "optional success message"
}
```

### Error
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": <optional>
  }
}
```

### Standard Error Codes
| Code | HTTP Status | Meaning |
|------|-------------|---------|
| `VALIDATION_ERROR` | 400 | Invalid request body or parameters |
| `NOT_FOUND` | 404 | Resource not found |
| `AUTH_ERROR` | 401 | Authentication required or invalid credentials |
| `AUTH_RATE_LIMITED` | 429 | Too many authentication attempts |
| `RATE_LIMITED` | 429 | Too many requests |
| `INSUFFICIENT_PERMISSIONS` | 403 | Role does not allow this operation |
| `ALREADY_PAID` | 400 | Order is already paid |
| `AMOUNT_MISMATCH` | 400 | Amount does not match expected total |
| `INVALID_FILE_TYPE` | 400 | Uploaded file type not allowed |
| `FILE_TOO_LARGE` | 400 | Uploaded file exceeds size limit |
| `CREATE_ERROR` | 400 | Resource creation failed |
| `UPDATE_ERROR` | 400 | Resource update failed |
| `DELETE_ERROR` | 500 | Resource deletion failed |
| `PAYMENT_ERROR` | 500 | Payment processing failed |
| `VERIFICATION_ERROR` | 500 | Payment verification failed |
| `UPLOAD_ERROR` | 500 | File upload failed |
| `INTERNAL_SERVER_ERROR` | 500 | Unexpected server error |

---

## 2. AUTHENTICATION

### POST `/api/auth/register`
Register a new user. Public self-registration always creates an `editor` (server ignores requested role).

**Request:**
```json
{ "email": "string", "password": "string" }
```

**Response:** `201` — `{ "data": { "user": { "id", "email", "role", "isActive" } } }`

### POST `/api/auth/login`
Authenticate and set HttpOnly `sessionToken` cookie. Rate limited.

**Request:**
```json
{ "email": "string", "password": "string" }
```

**Response:** `200` — `{ "data": { "user": { "id", "email", "role", "isActive" } } }`  
Cookie: `sessionToken` (HttpOnly, Secure in production, SameSite=Strict, Path=/, max-age from `SESSION_MAX_AGE_MS`)

### POST `/api/auth/logout`
Clear session cookie.

**Response:** `200` — `{ "data": { "message": "Logged out successfully" } }`

### GET `/api/auth/me`
Get current authenticated user. Requires valid session.

**Response:** `200` — `{ "data": { "user": { "id", "email", "role" } } }`

### POST `/api/auth/password-reset/request`
Request password reset (generic response to prevent email enumeration).

**Request:**
```json
{ "email": "string" }
```

**Response:** `200` — `{ "data": { "message": "If an account exists, a reset link has been sent" } }`

### POST `/api/auth/password-reset/confirm`
Confirm password reset.

**Request:**
```json
{ "token": "string", "password": "string" }
```

**Response:** `200` — `{ "data": { "message": "Password has been reset successfully" } }`

---

## 3. PRODUCTS

### GET `/api/products`
List products with optional filters and pagination.

**Auth behavior:** Public requests are limited to published products. If a non-admin requests a non-published `status`, API returns `403`. Admin/staff (authenticated) may query drafts/out-of-stock.

**Query params:** `search`, `category` (category id/slug, mapped internally), `status` (`published`/`draft`/`out_of_stock`), `featured`, `bestseller`, `inStock`, `page`, `limit`

**Response:** `200` — `{ "data": Product[], "total", "page", "limit", "totalPages" }`

### GET `/api/products/:id`
Get single product by ID. Public can access published products only; admin/staff can access drafts.

**Response:** `200` — `{ "data": Product }` or `404` / `403`

### GET `/api/products/slug/:slug`
Get single product by slug. Public can access published products only; admin/staff can access drafts.

**Response:** `200` — `{ "data": Product }` or `404` / `403`

### POST `/api/products`
Create a product. Requires admin role (`super_admin`/`administrator`/`editor`).

**Request:** Product fields (frontend-compatible camelCase and backend snake_case aliases accepted). `name`, `sku`, `slug` are required. `price` is in regular currency units (mapped to cents server-side).

**Response:** `201` — `{ "data": Product }` or `400`

### PUT `/api/products/:id`
Update a product. Requires admin role (`super_admin`/`administrator`/`editor`).

**Response:** `200` — `{ "data": Product }` or `404`/`400`

### DELETE `/api/products/:id`
Delete a product. Requires `super_admin` or `administrator`.

**Response:** `200` — `{ "data": { "message": "Product deleted" } }` or `404`

---

## 4. CATEGORIES

### GET `/api/categories`
List all categories ordered by display order.

**Response:** `200` — `{ "data": Category[] }`

### GET `/api/categories/:id`
Get single category.

**Response:** `200` — `{ "data": Category }` or `404`

### POST `/api/categories`
Create category. Requires admin role.

**Response:** `201` — `{ "data": Category }` or `400`

### PUT `/api/categories/:id`
Update category. Requires admin role.

**Response:** `200` — `{ "data": Category }` or `404`/`400`

### DELETE `/api/categories/:id`
Delete category. Requires super_admin or administrator.

**Response:** `200` — `{ "data": { "message": "Category deleted" } }` or `404`

---

## 5. ORDERS

### POST `/api/orders`
Create a new order. Public endpoint. Server validates products, quantities, prices. Idempotency key supported.

**Request:**
```json
{
  "customerName": "string",
  "customerPhone": "string",
  "customerAddress": "string",
  "items": [{ "productId", "productName", "productModel", "productSku", "quantity", "unitPriceCents" }],
  "subtotalCents": number,
  "discountCents": number,
  "totalCents": number,
  "currency": "string",
  "idempotencyKey": "string"
}
```

**Response:** `201` — `{ "data": Order }` or `400`

### GET `/api/orders`
List orders with filters. Requires admin/support role.

**Query params:** `search`, `orderStatus`, `paymentStatus`, `page`, `limit`

**Response:** `200` — `{ "data": Order[], "total", "page", "limit", "totalPages" }`

### GET `/api/orders/:id`
Get order by ID. Requires admin/support role.

**Response:** `200` — `{ "data": Order }` or `404`

### GET `/api/orders/number/:orderNumber`
Get order by human-readable order number. Public.

**Response:** `200` — `{ "data": Order }` or `404`

### PATCH `/api/orders/:id/status`
Update order status (orderStatus, paymentStatus, shippingStatus, adminNote). Requires admin/editor role.

**Request:** Partial order status fields

**Response:** `200` — `{ "data": Order }` or `404`/`400`

---

## 6. PAYMENTS

### POST `/api/payments/create`
Create a payment request for an order. Validates amount matches order total.

**Request:**
```json
{ "orderId": "string", "amountCents": number, "currency": "string", "provider": "card_to_card" }
```

**Response:** `201` — `{ "data": { "paymentId", "providerReference", "status", "amount", "currency" } }` or `400`/`404`

### POST `/api/payments/callback/:reference`
Payment provider callback (webhook). Verifies amount, updates payment and order transactionally. Idempotent.

**Request:** `{ "callbackData": { "amount", ... } }`

**Response:** `200` — `{ "data": { "status", "orderId", "orderNumber" } }` or `400`/`404`

### GET `/api/payments/status/:orderId`
Get latest payment status for an order.

**Response:** `200` — `{ "data": Payment }` or `404`

### POST `/api/payments/receipts/:orderId`
Upload payment receipt (admin). Validates file type (png/jpeg/jpg) and size (5MB max).

**Request:** multipart or JSON with file metadata

**Response:** `201` — `{ "data": PaymentReceipt }` or `400`/`404`

### POST `/api/payments/receipts/:receiptId/verify`
Approve or reject a payment receipt (admin).

**Request:** `{ "verified": true|false }`

**Response:** `200` — `{ "data": { "message": "Receipt approved/rejected" } }` or `404`

---

## 7. CUSTOMERS

### GET `/api/customers`
List customers with search and pagination. Requires admin/support role.

**Query params:** `search`, `page`, `limit`

**Response:** `200` — `{ "data": Customer[], "total", "page", "limit", "totalPages" }`

### GET `/api/customers/:id`
Get single customer. Requires admin/support role.

**Response:** `200` — `{ "data": Customer }` or `404`

### PATCH `/api/customers/:id`
Update customer. Requires admin/editor role.

**Response:** `200` — `{ "data": Customer }` or `404`/`400`

### PATCH `/api/customers/:id/block`
Block/unblock customer. Requires super_admin/administrator.

**Request:** `{ "status": "active|blocked|needs_approval" }`

**Response:** `200` — `{ "data": Customer }` or `404`/`400`

---

## 8. DISCOUNTS

### GET `/api/discounts`
List discount codes. Current implementation returns discount records (route exists publicly as `/api/discounts/active` and admin `/api/discounts` also uses the same handler).

**Response:** `200` — `{ "data": DiscountCode[] }`

### GET `/api/discounts/:id`
Get single discount. Requires admin role.

**Response:** `200` — `{ "data": DiscountCode }` or `404`

### POST `/api/discounts`
Create discount code. Requires admin role (`super_admin`/`administrator`/`editor`).

**Date fields:** `startDate` / `endDate` (or snake_case aliases) accept Gregorian ISO date strings (`YYYY-MM-DD`). Non-Gregorian date strings are ignored/stored as null.

**Response:** `201` — `{ "data": DiscountCode }` or `400`

### PUT `/api/discounts/:id`
Update discount code. Requires admin role.

**Response:** `200` — `{ "data": DiscountCode }` or `404`/`400`

### DELETE `/api/discounts/:id`
Delete discount code. Requires `super_admin`/`administrator`.

**Response:** `200` — `{ "data": { "message": "Discount deleted" } }` or `404`

---

## 9. CMS CONTENT

### GET `/api/cms`
Get all CMS content as key-value map.

**Response:** `200` — `{ "data": { "section.key": "value" } }`

### GET `/api/cms/section/:section`
Get CMS content for a specific section.

**Response:** `200` — `{ "data": { "key": "value" } }`

### PUT `/api/cms`
Update a single CMS content entry. Requires admin role.

**Request:** `{ "section": "string", "key": "string", "value": "string" }`

**Response:** `200` — `{ "data": { "section", "key", "value" } }` or `400`

### PUT `/api/cms/bulk`
Bulk update CMS content. Requires admin role.

**Request:** `{ "updates": [{ "section", "key", "value" }] }`

**Response:** `200` — `{ "data": { "message": "CMS content updated" } }` or `400`

---

## 10. STORE SETTINGS

### GET `/api/store-settings`
Get all store settings as key-value map.

**Response:** `200` — `{ "data": { "key": "value" } }`

### PUT `/api/store-settings`
Update a single store setting. Requires admin role.

**Request:** `{ "key": "string", "value": "string" }`

**Response:** `200` — `{ "data": { "key", "value" } }` or `400`

### PUT `/api/store-settings/bulk`
Bulk update store settings. Requires admin role.

**Request:** `{ "updates": [{ "key", "value" }] }`

**Response:** `200` — `{ "data": { "message": "Store settings updated" } }` or `400`

---

## 11. PAYMENT SETTINGS

### GET `/api/payment-settings`
Get payment configuration (card-to-card details). Public.

**Response:** `200` — `{ "data": PaymentSettings | null }`

### PUT `/api/payment-settings`
Update payment settings. Requires admin role.

**Request:** `{ "cardNumber", "accountHolder", "bankName", "enabled", "timeoutMinutes", "telegramSupport", "instructions" }`

**Response:** `200`/`201` — `{ "data": PaymentSettings }` or `400`

---

## 12. INQUIRIES

### POST `/api/inquiries`
Submit a contact inquiry. Public.

**Request:** `{ "name", "email", "projectType", "brief" }`

**Response:** `201` — `{ "data": Inquiry }` or `400`

### GET `/api/inquiries`
List inquiries. Requires admin/support role.

**Response:** `200` — `{ "data": Inquiry[] }`

---

## 13. HEALTH CHECK

### GET `/api/health` (also `/health`)
Server health endpoint.

**Response:** `200` when DB connected, `503` when degraded.
```json
{
  "status": "ok|degraded",
  "timestamp": "ISO string",
  "database": "connected|disconnected|unknown",
  "migrations": [/* migration status */] | null
}
```

## 14. UPLOADS (Current Implementation)

> Production note: local disk uploads are ephemeral on Vercel. No durable object storage integration is configured yet.

### POST `/api/uploads/product-image`
Upload a product image (admin/editor roles). Multipart form field: `image`.

### POST `/api/uploads/receipt`
Upload a payment receipt (admin/staff roles). Multipart form fields include `receipt` and `orderId`. **Not a public customer endpoint.**

### GET `/api/uploads/receipts/:id`
Get receipt metadata (admin/staff roles).

### DELETE `/api/uploads/receipts/:id`
Delete receipt metadata/file record (super_admin/administrator).

---

## 15. DATA TYPES

### Product
| Field | Type | Notes |
|-------|------|-------|
| id | string (UUID) | |
| categoryId | string (UUID) | optional |
| name | string | |
| model | string | |
| sku | string | unique |
| shortDescription | string | optional |
| fullDescription | string | optional |
| priceCents | integer | >= 0 |
| discountPriceCents | integer | >= 0, <= priceCents |
| stock | integer | >= 0 |
| status | 'published' | 'draft' | 'out_of_stock' |
| featured | boolean | |
| bestseller | boolean | |
| isNew | boolean | |
| salesCount | integer | >= 0 |
| slug | string | unique |
| seoTitle | string | optional |
| metaDescription | string | optional |
| mainImageUrl | string | optional |
| mainImageAlt | string | optional |
| createdAt | string (ISO) | |
| updatedAt | string (ISO) | |

### Order
| Field | Type | Notes |
|-------|------|-------|
| id | string (UUID) | |
| orderNumber | string | unique |
| customerId | string (UUID) | optional |
| customerName | string | |
| customerPhone | string | |
| customerAddress | string | |
| subtotalCents | integer | >= 0 |
| discountCents | integer | >= 0 |
| totalCents | integer | >= 0 |
| currency | string | default 'IRT' |
| paymentStatus | 'pending' | 'pending_receipt' | 'paid' |
| orderStatus | 'reviewing' | 'completed' | 'suspended' | 'cancelled' |
| shippingStatus | 'waiting_approval' | 'delivered' | 'queued' | 'not_sent' |
| createdAt | string (ISO) | |
| updatedAt | string (ISO) | |

### Order Item
| Field | Type |
|-------|------|
| productId | string (UUID) |
| productName | string |
| productModel | string |
| productSku | string |
| quantity | integer >= 1 |
| unitPriceCents | integer >= 0 |
| snapshotData | JSONB |

### Payment
| Field | Type |
|-------|------|
| id | string (UUID) |
| orderId | string (UUID) |
| provider | string |
| providerReference | string |
| amountCents | integer >= 0 |
| currency | string |
| status | 'pending' | 'paid' | 'failed' | 'refunded' |
| callbackVerified | boolean |

### Discount Code
| Field | Type |
|-------|------|
| code | string (unique) |
| type | 'percentage' | 'fixed' |
| valueCents | integer >= 0 |
| minPurchaseCents | integer >= 0 |
| maxDiscountCents | integer >= 0 |
| startDate | date |
| endDate | date |
| usedCount | integer >= 0 |
| usageLimit | integer > 0 |
| status | 'active' | 'expired' | 'inactive' |

### Customer
| Field | Type |
|-------|------|
| id | string (UUID) |
| name | string |
| phone | string |
| email | string |
| tier | string |
| status | 'active' | 'needs_approval' | 'blocked' |
| orderCount | integer >= 0 |
| totalSpentCents | integer >= 0 |

---

## 16. AUTHORIZATION MATRIX

| Endpoint | Public | Support | Editor | Administrator | Super Admin |
|----------|--------|---------|--------|---------------|-------------|
| auth/* | yes | — | — | — | — |
| products GET | yes | yes | yes | yes | yes |
| products POST/PUT | no | no | yes | yes | yes |
| products DELETE | no | no | no | yes | yes |
| categories GET | yes | yes | yes | yes | yes |
| categories POST/PUT | no | no | yes | yes | yes |
| categories DELETE | no | no | no | yes | yes |
| orders POST | yes | — | — | — | — |
| orders GET | no | yes | yes | yes | yes |
| orders PATCH status | no | no | yes | yes | yes |
| customers GET | no | yes | yes | yes | yes |
| customers PATCH | no | no | yes | yes | yes |
| customers PATCH block | no | no | no | yes | yes |
| discounts GET | yes | yes | yes | yes | yes |
| discounts POST/PUT | no | no | yes | yes | yes |
| discounts DELETE | no | no | no | yes | yes |
| cms GET | yes | yes | yes | yes | yes |
| cms PUT | no | no | yes | yes | yes |
| store-settings GET | yes | yes | yes | yes | yes |
| store-settings PUT | no | no | yes | yes | yes |
| payment-settings GET | yes | yes | yes | yes | yes |
| payment-settings PUT | no | no | yes | yes | yes |
| inquiries POST | yes | — | — | — | — |
| inquiries GET | no | yes | yes | yes | yes |
| payments/* | mixed | yes | yes | yes | yes |
