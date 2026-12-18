# ARCHITECTURE — ALIMODES / HOOD

**Project:** ALIMODES  
**Version:** 1.0 (target reconstruction)  
**Date:** 2026-12-17

---

## 1. CURRENT ARCHITECTURE (Frontend-Only Prototype)

```
┌─────────────────────────────────────────────────────────────┐
│                    Browser (React SPA)                      │
│  ┌─────────────┐  ┌─────────────────────────────────────┐  │
│  │   React     │  │  StoreContext (React Context)       │  │
│  │   Router    │  │  • useState for all domain data     │  │
│  │   (custom)  │  │  • useEffect → localStorage sync    │  │
│  └─────────────┘  │  • No auth, no sessions, no roles   │  │
│                   └─────────────────────────────────────┘  │
│                           │                                  │
│                           ▼                                  │
│                   localStorage (sole persistence)            │
│                   key: alimodes_app_state_v2                  │
└─────────────────────────────────────────────────────────────┘
```

**Problems with current architecture:**
- No server-side authority. Client can modify any data.
- No authentication or authorization.
- No API layer. All logic is frontend-only.
- No database. Data lost if localStorage cleared.
- No file storage. Images stored as Base64 strings.
- No payment integration. All transactions simulated.

---

## 2. TARGET ARCHITECTURE (Full-Stack Reconstruction)

### 2.1 High-Level Architecture

```
┌─────────────────┐      HTTPS/WSS      ┌─────────────────────────────────┐
│   Browser       │◄────────────────────►│      Node.js API Server         │
│  (React SPA)    │                      │  (Express + TypeScript)          │
│                 │                      │                                 │
│  ┌──────────┐  │                      │  ┌──────────┐  ┌──────────┐   │
│  │  UI      │  │                      │  │  Auth    │  │  API     │   │
│  │  Layer   │  │                      │  │  Middle- │  │  Routes  │   │
│  │  (Vite)  │  │                      │  │  ware    │  │  (REST)  │   │
│  └──────────┘  │                      │  └──────────┘  └──────────┘   │
│                 │                      │         │          │          │
│                 │                      │         ▼          ▼          │
│                 │                      │   ┌─────────────────────┐    │
│                 │◄────────────────────►│   │ Business Logic      │    │
│                 │   HTTPS (assets)     │   │  (services)         │    │
│                 │                      │   └─────────────────────┘    │
│                 │                      │         │          │          │
│                 │                      │         ▼          ▼          │
│                 │                      │   ┌──────────┐  ┌────────┐  │
│                 │                      │   │  Repos   │  │  DB    │  │
│                 │                      │   │  (SQL)   │  │  Pool  │  │
│                 │                      │   └──────────┘  └────────┘  │
│                 │                      │         │                  │
│                 │                      │         ▼                  │
│                 │                      │   ┌─────────────────┐      │
│                 │                      │   │ PostgreSQL      │      │
│                 │                      │   │ (normalized)    │      │
│                 │                      │   └─────────────────┘      │
│                 │                      │         │                  │
│                 │                      │         ▼                  │
│                 │                      │   ┌─────────────────┐      │
│                 └─────────────────────►│   Object Storage  │      │
│                                        │   (receipts, etc) │      │
│                                        │   (private S3-compat)│    │
│                                        └─────────────────────┘      │
└───────────────────────────────────────────────────────────────────────┘
```

### 2.2 Layer Separation

| Layer | Responsibility | Technology |
|-------|---------------|------------|
| **Presentation** | React components, routing, forms, RTL layout | React 19, Vite, Tailwind 4 |
| **API Client** | Typed fetch client, request/response interceptors, auth token attachment | Native fetch + wrapper |
| **API Layer** | REST endpoints, input validation, error handling | Express 4, TypeScript |
| **Auth Layer** | Password hashing (bcrypt), session management (HttpOnly cookies), CSRF, rate limiting | bcrypt, express-session or JWT + cookies |
| **Business Logic** | Order calculation, payment verification, inventory checks, discount application | Service layer (pure functions/classes) |
| **Data Access** | Parameterized queries, transactions, migrations | `pg` (node-postgres), `pg-migrate` or custom |
| **Storage** | Product images, receipt files, signed URLs | S3-compatible object storage or local filesystem with auth middleware |
| **External** | Payment gateway callbacks, email notifications | Provider SDKs (to be configured) |

### 2.3 Directory Structure (Target)

```
hood/
├── src/                    # Frontend (Vite + React)
│   ├── components/
│   ├── context/            # Auth context (replaces StoreContext for auth)
│   ├── pages/site/
│   ├── pages/admin/
│   ├── services/           # API client functions
│   ├── utils/
│   ├── types.ts            # Shared types (extended with API response types)
│   ├── App.tsx
│   └── main.tsx
├── server/                 # Backend (Node.js + Express + TypeScript)
│   ├── config/             # Environment config
│   ├── controllers/        # Route handlers
│   ├── middleware/         # Auth, validation, error handling, rate limiting
│   ├── routes/             # REST API routes
│   ├── services/           # Business logic
│   ├── repositories/       # Database access layer
│   ├── migrations/         # SQL migration files
│   ├── seed/               # Development seed data
│   ├── uploads/            # Local file storage (dev only)
│   └── index.ts            # Server entry point
├── docs/                   # Documentation
├── tests/                  # Test suite
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── package.json
├── tsconfig.json
├── vite.config.ts
└── .env.example
```

---

## 3. DATA MODEL (Normalized PostgreSQL)

### Core Entities

```
users (id, email, password_hash, role, created_at, updated_at)
roles (id, name, permissions[])
user_roles (user_id, role_id)
customers (id, user_id, name, phone, email, tier, status, created_at)
categories (id, name, slug, order, image_url, active, created_at)
products (id, category_id, name, model, sku, description_short, description_full,
          price_cents, discount_price_cents, stock, status, featured, bestseller,
          is_new, sales_count, telegram_link, seo_title, slug, meta_description,
          main_image_url, main_image_alt, created_at, updated_at)
product_images (id, product_id, url, alt_text, sort_order, created_at)
orders (id, order_number, customer_id, customer_name, customer_phone, customer_address,
        subtotal_cents, discount_cents, total_cents, currency, payment_status,
        order_status, shipping_status, payment_method, shipping_method,
        tracking_number, admin_note, created_at, updated_at)
order_items (id, order_id, product_id, product_name, product_model, quantity,
             unit_price_cents, snapshot_data)
payments (id, order_id, provider, provider_reference, amount_cents, currency,
          status, callback_verified, verified_at, created_at)
payment_receipts (id, order_id, file_path, file_name, mime_type, size_bytes,
                  uploaded_at, verified_by_admin_at)
discount_codes (id, code, type, value_cents, min_purchase_cents, max_discount_cents,
                start_date, end_date, used_count, usage_limit, applicable_product,
                applicable_category, status, created_at)
discount_usage (id, discount_code_id, order_id, used_at)
cms_content (id, section, key, value, updated_at)
store_settings (id, key, value, updated_at)
payment_settings (id, card_number, account_holder, bank_name, enabled,
                  timeout_minutes, telegram_support, instructions, updated_at)
inquiries (id, name, email, project_type, brief, created_at)
audit_logs (id, actor_id, action, entity_type, entity_id, old_values, new_values,
            ip_address, created_at)
sessions (id, user_id, token_hash, expires_at, created_at)
```

### Key Constraints

- All monetary values stored as **cents** (integers) to avoid floating-point errors.
- `order_number` unique, human-readable (e.g., `#ALM-1085`).
- `slug` unique per product, validated server-side.
- Foreign keys with `ON DELETE CASCADE` where appropriate.
- Indexes on: `orders.customer_id`, `orders.order_number`, `products.slug`, `products.category_id`, `payments.provider_reference`, `sessions.token_hash`.

---

## 4. API ENDPOINTS (Planned)

### Authentication
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/api/auth/register` | Register admin user | Public |
| POST | `/api/auth/login` | Login, set HttpOnly session cookie | Public |
| POST | `/api/auth/logout` | Clear session cookie | Authenticated |
| GET | `/api/auth/me` | Get current user | Authenticated |
| POST | `/api/auth/password-reset/request` | Request password reset | Public |
| POST | `/api/auth/password-reset/confirm` | Confirm password reset | Public |

### Products
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/api/products` | List products (with filters, pagination) | Public |
| GET | `/api/products/:id` | Get single product | Public |
| POST | `/api/products` | Create product | Admin |
| PUT | `/api/products/:id` | Update product | Admin |
| DELETE | `/api/products/:id` | Delete product | Admin |
| POST | `/api/products/:id/images` | Upload product image | Admin |

### Categories
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/api/categories` | List categories | Public |
| POST | `/api/categories` | Create category | Admin |
| PUT | `/api/categories/:id` | Update category | Admin |
| DELETE | `/api/categories/:id` | Delete category | Admin |

### Orders
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/api/orders` | List orders (filtered) | Admin |
| GET | `/api/orders/:id` | Get order detail | Admin / Owner |
| POST | `/api/orders` | Create order (server-validated) | Public |
| PUT | `/api/orders/:id/status` | Update order status | Admin |
| POST | `/api/orders/:id/receipt` | Upload payment receipt | Authenticated |

### Payments
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/api/payments/create` | Create payment request | Authenticated |
| POST | `/api/payments/callback` | Provider callback (server-to-server) | Public (webhook) |
| GET | `/api/payments/verify/:reference` | Verify payment | Authenticated |

### CMS / Settings
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | `/api/cms` | Get CMS content | Public |
| PUT | `/api/cms` | Update CMS content | Admin |
| GET | `/api/settings` | Get store settings | Public |
| PUT | `/api/settings` | Update store settings | Admin |
| GET | `/api/payment-settings` | Get payment settings | Public |
| PUT | `/api/payment-settings` | Update payment settings | Admin |

### Inquiries
| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/api/inquiries` | Submit contact inquiry | Public |
| GET | `/api/inquiries` | List inquiries | Admin |

---

## 5. AUTHENTICATION & AUTHORIZATION

### Strategy
- **Session-based** with HttpOnly, Secure, SameSite=Strict cookies.
- **Password hashing:** bcrypt with cost factor 12.
- **CSRF:** Double-submit cookie or SameSite cookie protection for state-changing operations.
- **Rate limiting:** Express rate-limit middleware on auth endpoints (5 attempts per 15 minutes).
- **Session expiration:** 24 hours absolute, sliding window on activity.
- **Session revocation:** Delete session token on logout; support admin-initiated revocation.

### Roles
| Role | Permissions |
|------|-------------|
| Super Admin | Full access including user management, system settings |
| Administrator | Products, orders, customers, discounts, CMS, payment settings |
| Editor | Products, categories, CMS content (no orders/customers) |
| Support | View orders, customers, inquiries (no writes) |

---

## 6. PAYMENT ARCHITECTURE

### Provider Abstraction
A `PaymentProvider` interface with implementations:
- `CardToCardProvider` — Manual bank transfer with receipt upload
- `GatewayProvider` — Real payment gateway (to be configured; sandbox path available)

### Payment Lifecycle
1. Client creates order → server calculates totals server-side → returns `pending_receipt` status.
2. For card-to-card: client uploads receipt image → stored privately → admin verifies.
3. For gateway: server creates provider payment → client redirected → provider callback → server-to-server verification → order status updated transactionally.

**Rule:** Only verified payments transition order to `paid`. Never trust client-reported payment status.

---

## 7. FILE STORAGE

### Private Storage (Receipts)
- Stored outside web root or in private bucket.
- Access via signed URLs with short expiry.
- File type validation (image/png, image/jpeg).
- Max size: 5 MB.
- Randomized storage keys (UUID + timestamp).

### Public Storage (Product Images)
- Publicly accessible via CDN or static server.
- Optimized/compressed on upload.
- Fallback placeholder for missing images.

---

## 8. DEPLOYMENT TARGET

The repository references `alimodes.vercel.app` in `seedData.ts` (`canonicalUrl`). Vercel is the likely hosting target.

**Vercel considerations:**
- Serverless functions supported (Node.js runtime).
- No persistent Express process. Use Vercel serverless API routes (`/api/*`).
- Environment variables configured in Vercel dashboard.
- PostgreSQL via external provider (e.g., Neon, Supabase, or managed RDS).
- File storage via external S3-compatible service.

**Alternative:** If self-hosted/VPS, a persistent Express process with PostgreSQL on the same or separate host.

---

## 9. SECURITY BOUNDARIES

```
┌──────────────┐         ┌──────────────────┐
│   Browser    │         │   API Server     │
│  (untrusted) │────────►│ (trusted boundary)│
│              │         │                  │
│  - localStorage (prefs only) │  - All business logic here   │
│  - No secrets       │         │  - All auth checks here      │
│  - No price trust   │         │  - All payment verification  │
└──────────────┘         └──────────────────┘
```

**Rule:** No secrets, API keys, or credentials in frontend code. All sensitive values in server environment variables only.

---

## 10. MIGRATION PATH FROM CURRENT

1. **Phase 1:** Keep frontend as-is; add API client layer that points to a stub/mock server for development.
2. **Phase 2:** Build Express API with PostgreSQL. Migrate localStorage data via seed scripts.
3. **Phase 3:** Add authentication middleware. Protect all admin routes.
4. **Phase 4:** Replace localStorage writes with API calls. Add loading/error states.
5. **Phase 5:** Add payment provider integration, file storage, tests.
6. **Phase 6:** Deploy to Vercel (serverless) or VPS with persistent server.
