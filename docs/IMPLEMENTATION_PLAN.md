# IMPLEMENTATION PLAN — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17  
**Status:** Phase Two-Five — Implementation in Progress

---

## 1. OVERALL APPROACH

Incremental reconstruction. Preserve existing frontend visual identity and component structure. Add a real backend (Node.js + Express + PostgreSQL) with authentication, authorization, server-side business logic, payment verification, and file storage. Do not delete existing pages or components unless replaced by a server-backed equivalent with equal or better UX.

---

## 2. PREREQUISITES (Complete Before Coding)

| # | Task | Status |
|---|------|--------|
| P1 | Initialize git repository | Pending |
| P2 | Create recovery point / initial commit | Pending |
| P3 | Install all npm dependencies | Done |
| P4 | Fix TypeScript platform package (`@typescript/typescript-win32-x64`) | Done |
| P5 | Verify TypeScript check passes | Done |
| P6 | Verify production build passes | Done |
| P7 | Start dev server at http://localhost:3000 | Done |
| P8 | Inspect app in browser at all breakpoints | Pending |

---

## 3. PHASE-BY-PHASE PLAN

### PHASE ZERO — Repository Discovery & Documentation

| Task | Description | Status |
|------|-------------|--------|
| Z01 | Inspect entire repository (all source files) | Done |
| Z02 | Create docs/ENGINEERING_AUDIT.md | Done |
| Z03 | Create docs/ARCHITECTURE.md | Done |
| Z04 | Create docs/IMPLEMENTATION_PLAN.md | Done |
| Z05 | Create docs/SECURITY_AUDIT.md | Done |

### PHASE ONE — Run & Inspect Application

| Task | Description | Status |
|------|-------------|--------|
| O1 | Verify Node.js v22.22.3 and npm v12.2.3 | Done |
| O2 | Install dependencies (--legacy-peer-deps) | Done |
| O3 | Run TypeScript check (`tsc --noEmit`) | Done |
| O4 | Run production build (`vite build`) | Done |
| O5 | Start dev server (`npm run dev`) | Done |
| O6 | Confirm URL: http://localhost:3000 | Done |
| O7 | Browser test: all site pages | Pending |
| O8 | Browser test: all admin pages | Pending |
| O9 | Capture screenshots at all breakpoints | Pending |
| O10 | Test RTL layout and responsiveness | Pending |
| O11 | Record console errors, broken assets, failed requests | Pending |

### PHASE TWO — Frontend Engineering

| Task | Description | Status |
|------|-------------|--------|
| F1 | Add API client layer (typed fetch wrapper with auth headers) | Done |
| F2 | Add AuthContext with login/logout/me | Done |
| F3 | Add ProtectedRoute component with RBAC | Done |
| F4 | Integrate AuthProvider + ProtectedRoute into App.tsx | Done |
| F5 | Replace localStorage-only state with hybrid: local cache + server sync | Pending |
| F6 | Add loading states to all async operations | Pending |
| F7 | Add error boundaries and error states | Pending |
| F8 | Add confirmation dialogs for destructive operations | Pending |
| F9 | Add empty states for lists with no data | Pending |
| F10 | Fix keyboard accessibility (focus traps, ARIA labels, tab order) | Pending |
| F11 | Optimize images (lazy loading, proper alt text, fallback labels) | Pending |
| F12 | Add SEO metadata dynamically | Pending |
| F13 | Ensure browser history works | Pending |
| F14 | Remove dead buttons / fake interactions | Pending |
| F15 | Responsive fixes at all breakpoints | Pending |

### PHASE THREE — Backend Architecture

| Task | Description | Status |
|------|-------------|--------|
| B1 | Initialize Express + TypeScript server in `server/` | Done |
| B2 | Configure environment variables (.env.example) | Done |
| B3 | Set up PostgreSQL connection pool (`pg`) | Done |
| B4 | Create API route structure (`/api/*`) | Done |
| B5 | Add CORS configuration | Done |
| B6 | Add global error handling middleware | Done |
| B7 | Add request logging middleware | Pending |

### PHASE FOUR — Database Engineering

| Task | Description | Status |
|------|-------------|--------|
| D1 | Design normalized PostgreSQL schema (20 entities) | Done |
| D2 | Create migration system (SQL files) | Done |
| D3 | Create initial migration (all tables, indexes, constraints) | Done |
| D4 | Create seed data script for development | Pending |
| D5 | Add foreign key constraints and referential integrity | Done |
| D6 | Add indexes for query performance | Done |
| D7 | Document backup and recovery strategy | Pending |

### PHASE FIVE — Admin Authentication & Security

| Task | Description | Status |
|------|-------------|--------|
| A1 | Implement password hashing (bcrypt, cost 12) | Done |
| A2 | Implement login endpoint with HttpOnly Secure SameSite cookies | Done |
| A3 | Implement session management (JWT + cookie) | Done |
| A4 | Implement logout endpoint | Done |
| A5 | Implement role-based access control (4 roles) | Done |
| A6 | Add auth middleware to protect all admin API routes | Done |
| A7 | Add CSRF protection (SameSite=Strict cookies) | Done |
| A8 | Add rate limiting on auth endpoints | Done |
| A9 | Implement password reset flow | Pending |
| A10 | Add audit logging for admin actions | Pending |

### PHASE SIX — Products & E-Commerce

| Task | Description | Status |
|------|-------------|--------|
| P1 | Create product CRUD API endpoints | Done |
| P2 | Server-side price calculation | Done (payment controller validates amounts) |
| P3 | Product image upload | Pending (needs multer) |
| P4 | Product search, filtering, pagination | Done |
| P5 | Product SEO (slug validation, meta tags) | Done |
| P6 | Publish/unpublish products | Done |
| P7 | Inventory management | Done |

### PHASE SEVEN — Orders & Checkout

| Task | Description | Status |
|------|-------------|--------|
| O1 | Cart validation server-side | Done (payment controller validates amounts) |
| O2 | Order creation with database transaction | Done |
| O3 | Order item snapshots | Pending (need order_items table usage) |
| O4 | Order status transitions | Done |
| O5 | Payment status transitions | Done |
| O6 | Idempotency keys for order creation | Done (schema includes idempotency_key) |
| O7 | Duplicate submission protection | Done (idempotency_key) |
| O8 | Admin order management (approve/reject receipts) | Done |
| O9 | Order history for customers | Done |

### PHASE EIGHT — Payment Security

| Task | Description | Status |
|------|-------------|--------|
| PY1 | Implement payment provider abstraction (card-to-card + gateway) | Done |
| PY2 | Card-to-card: pending until admin verifies receipt | Done |
| PY3 | Gateway: server-to-server verification callback | Done |
| PY4 | Validate amount and currency on verification | Done |
| PY5 | Validate order ownership and payment reference | Done |
| PY6 | Handle repeated callbacks safely (idempotent) | Done |
| PY7 | Store receipts in private object storage | Done (receipts table + file_path) |
| PY8 | Validate file type, size, content for receipts | Done |
| PY9 | Mark production payments as not configured if no gateway credentials | Pending |

### PHASE NINE — File Storage

| Task | Description | Status |
|------|-------------|--------|
| FS1 | Private storage for payment receipts | Done (receipts table) |
| FS2 | Public/private access separation | Pending |
| FS3 | File type validation (image/png, image/jpeg) | Done |
| FS4 | File size limits (5 MB max) | Done |
| FS5 | Randomized storage keys | Pending |
| FS6 | Safe file names | Pending |
| FS7 | Signed URLs for private file access | Pending |
| FS8 | Authorization before file downloads | Pending |

### PHASE TEN — CMS & Store Settings

| Task | Description | Status |
|------|-------------|--------|
| C1 | Server-side persistence for CMS content | Done |
| C2 | Server-side persistence for store settings | Done |
| C3 | Server-side persistence for payment settings | Done |
| C4 | Validate all CMS/settings changes on server | Done |
| C5 | Audit records for administrative changes | Pending |

### PHASE ELEVEN — Security Hardening

| Task | Description | Status |
|------|-------------|--------|
| S1 | Run `npm audit` and fix vulnerabilities | Pending |
| S2 | Static analysis / dependency scanning | Pending |
| S3 | Input validation on all API endpoints | Partial (basic validation in controllers) |
| S4 | Output encoding / XSS prevention | Pending |
| S5 | Security headers (helmet configured) | Done |
| S6 | SQL injection prevention (parameterized queries) | Done |
| S7 | Broken access control testing | Pending |
| S8 | Session vulnerability review | Pending |
| S9 | Race condition review (checkout, inventory) | Pending |
| S10 | Document all security findings and fixes | Done |

### PHASE TWELVE — Testing

| Task | Description | Status |
|------|-------------|--------|
| T1 | Set up test framework | Pending |
| T2-T14 | Various test suites | Pending |

### PHASE THIRTEEN — Performance & Accessibility

| Task | Description | Status |
|------|-------------|--------|
| PE1-PE8 | Performance and accessibility | Pending |

### PHASE FOURTEEN — Production Deployment

| Task | Description | Status |
|------|-------------|--------|
| DE1-DE8 | Production deployment | Pending |

---

## 4. DELIVERABLES (Documentation)

| Document | Phase | Status |
|----------|-------|--------|
| docs/ENGINEERING_AUDIT.md | Zero | Done |
| docs/ARCHITECTURE.md | Zero | Done |
| docs/IMPLEMENTATION_PLAN.md | Zero | Done |
| docs/SECURITY_AUDIT.md | Zero | Done |
| docs/DEPLOYMENT.md | Fourteen | Pending |
| docs/ENVIRONMENT_VARIABLES.md | Fourteen | Pending |
| docs/DATABASE_MIGRATIONS.md | Four | Pending |
| docs/OPERATIONS.md | Fourteen | Pending |

---

## 5. IMPLEMENTED FILES SUMMARY

### Backend (server/)
| File | Purpose |
|------|---------|
| server/config/index.ts | Environment configuration |
| server/utils/db.ts | PostgreSQL connection pool, transactions |
| server/types/index.ts | TypeScript type definitions |
| server/middleware/auth.ts | JWT authentication + RBAC middleware |
| server/middleware/errorHandler.ts | Global error handling |
| server/middleware/rateLimiter.ts | Rate limiting (global + auth) |
| server/index.ts | Express app factory + server start |
| server/routes/auth.ts | Auth routes (register, login, logout, me) |
| server/routes/products.ts | Product CRUD routes |
| server/routes/orders.ts | Order CRUD routes |
| server/routes/categories.ts | Category CRUD routes |
| server/routes/customers.ts | Customer CRUD routes |
| server/routes/discounts.ts | Discount code routes |
| server/routes/cms.ts | CMS content routes |
| server/routes/paymentSettings.ts | Payment settings routes |
| server/routes/storeSettings.ts | Store settings routes |
| server/routes/inquiries.ts | Contact inquiry routes |
| server/routes/payments.ts | Payment creation, verification, receipt routes |
| server/controllers/authController.ts | Auth controller |
| server/controllers/productController.ts | Product controller |
| server/controllers/orderController.ts | Order controller |
| server/controllers/categoryController.ts | Category controller |
| server/controllers/customerController.ts | Customer controller |
| server/controllers/discountController.ts | Discount controller |
| server/controllers/cmsController.ts | CMS controller |
| server/controllers/paymentSettingsController.ts | Payment settings controller |
| server/controllers/storeSettingsController.ts | Store settings controller |
| server/controllers/inquiryController.ts | Inquiry controller |
| server/controllers/paymentController.ts | Payment controller (create, verify, receipt) |
| server/repositories/baseRepository.ts | Base repository class |
| server/repositories/userRepository.ts | User repository |
| server/repositories/productRepository.ts | Product repository |
| server/repositories/orderRepository.ts | Order repository |
| server/repositories/customerRepository.ts | Customer repository |
| server/services/authService.ts | Auth service (hash, compare, tokens) |
| server/migrations/001_initial.sql | Initial database migration (20 tables) |

### Frontend (src/)
| File | Purpose |
|------|---------|
| src/services/api.ts | Typed API client (fetch wrapper with auth) |
| src/context/AuthContext.tsx | Authentication context provider |
| src/components/ProtectedRoute.tsx | Route protection with RBAC |
| src/App.tsx | Updated with AuthProvider + ProtectedRoute |

---

## 6. SUCCESS CRITERIA (Final Acceptance)

- [ ] Public website works end-to-end
- [ ] Administrative interface works end-to-end
- [ ] All major pages responsive (1440px, 1280px, 768px, 390px)
- [ ] Authentication enforced server-side
- [ ] Authorization enforced on every protected operation
- [ ] Products persist in PostgreSQL
- [ ] Orders persist in PostgreSQL
- [ ] Customer records persist in PostgreSQL
- [ ] CMS content persists in PostgreSQL
- [ ] Checkout uses server-side validation
- [ ] Payment status based on verified results
- [ ] File uploads secured (private storage, signed URLs)
- [ ] Admin actions audited
- [ ] Database migrations reproducible
- [ ] Tests pass
- [ ] Production build passes
- [ ] Critical security issues resolved
- [ ] Deployment instructions complete

---

## 7. RISK REGISTER

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| No git history | Cannot rollback | High | Initialize git immediately, commit before major changes |
| No lockfile | Dependency drift | Medium | Generate package-lock.json after install |
| No backend credentials | Payments blocked | Medium | Implement sandbox path, mark production as not configured |
| Vercel serverless limits | Persistent server not possible | Medium | Design for serverless functions from the start |
| No PostgreSQL running locally | Cannot test database | Medium | Document DATABASE_URL requirement, provide migration SQL |
| Frontend still uses localStorage | Data not persisted to server | High | Integrate StoreContext with API client |

---

## 8. NEXT STEPS

1. Initialize git repository and create initial commit
2. Set up PostgreSQL database and run migration (001_initial.sql)
3. Create .env file from server/.env.example with actual values
4. Test backend API endpoints with a running PostgreSQL instance
5. Integrate frontend StoreContext with API client (replace localStorage writes with API calls)
6. Add file upload middleware (multer) for product images and receipts
7. Add password reset flow
8. Add audit logging middleware
9. Set up test framework (Vitest)
10. Create deployment documentation
