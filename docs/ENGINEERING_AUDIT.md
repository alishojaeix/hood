# ENGINEERING AUDIT — ALIMODES / HOOD

**Repository:** `C:\Users\lenovo\Desktop\hood`
**Project:** ALIMODES — Creative Developer Portfolio, Digital Storefront & Persian RTL Admin Console
**Audit Date:** 2026-12-17
**Auditor:** Kilo (Lead Software Architect)

---

## 1. EXECUTIVE SUMMARY

The ALIMODES repository is a **frontend-only React + Vite SPA** with no backend, no database, no authentication, and no persistent server-side state. All application data (products, orders, customers, CMS content, discounts, settings) lives exclusively in **browser localStorage** under the key `alimodes_app_state_v2`. The visual implementation is complete and polished, matching the design references in `design/`, but every functional interaction is a local-only mockup.

**Overall Status:** Frontend prototype (visual mockup). Not production-ready. Zero server-side enforcement.

---

## 2. REPOSITORY INVENTORY

### Root Files

| File | Purpose | Status |
|------|---------|--------|
| `package.json` | React 19, Vite 8, Tailwind 4, Google GenAI SDK, Express | Implemented |
| `vite.config.ts` | Vite config with Tailwind, React plugin, `copy-unbundled-src-assets` | Implemented |
| `tsconfig.json` | TypeScript strict config, path alias `@/*` → root | Implemented |
| `index.html` | RTL HTML entry, Persian fonts (Vazirmatn, JetBrains Mono) | Implemented |
| `.gitignore` | Ignores `node_modules/`, `dist/`, `.env*` | Implemented |
| `.env.example` | `GEMINI_API_KEY`, `APP_URL` placeholders | Implemented (example only) |
| `README.md` | AI Studio app deployment instructions | Implemented |
| `metadata.json` | App metadata, declares `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` | Implemented |

### Source Structure

```
src/
├── App.tsx                 # Route router, toast overlay
├── main.tsx                # React root render
├── index.css               # Tailwind imports + design tokens
├── types.ts                # TypeScript interfaces (200 lines)
├── context/
│   └── StoreContext.tsx    # In-memory state + localStorage persistence
├── components/
│   ├── PublicLayout.tsx    # RTL header + footer for site pages
│   ├── AdminLayout.tsx     # RTL sidebar + header for admin pages
│   └── SafeImage.tsx       # Image component with error fallback
├── data/
│   └── seedData.ts         # All mock data: products, orders, customers, CMS, etc.
├── utils/
│   └── formatters.ts       # Persian digit conversion, price formatting
├── pages/site/
│   ├── SiteHome.tsx        # Hero, project grid, product modals
│   ├── SiteWork.tsx        # Portfolio archive + template catalog
│   ├── SiteAbout.tsx       # Studio about page
│   ├── SiteServices.tsx    # Services grid
│   ├── SiteContact.tsx     # Contact form (inquiry submission)
│   └── SiteCheckout.tsx    # 3-step cart/checkout (fully client-side)
└── pages/admin/
    ├── AdminDashboard.tsx
    ├── AdminProducts.tsx
    ├── AdminProductEditor.tsx
    ├── AdminCategories.tsx
    ├── AdminOrders.tsx
    ├── AdminCustomers.tsx
    ├── AdminDiscounts.tsx
    ├── AdminCMS.tsx
    ├── AdminPaymentSettings.tsx
    └── AdminSettings.tsx
```

### Design References

`design/` contains 16 HTML files: 5 full site page screenshots (SITE_1–SITE_5) and 12 admin screen references (SCREEN_8–SCREEN_17). These are **static HTML design mocks**, not part of the running application. The React source implements matching visuals but with no functional backend.

### Assets

- `public/assets/aistudio/image_ff228582.png` — AI Studio branding image
- All product/hero images hotlinked from Googleusercontent URLs (external, not self-hosted)

### Missing / Absent

| Item | Status |
|------|--------|
| Lockfile (`package-lock.json`) | NOT PRESENT |
| Test files (`*.test.*`, `*.spec.*`) | NOT PRESENT |
| Backend server code | NOT PRESENT |
| Database configuration | NOT PRESENT |
| Authentication system | NOT PRESENT |
| API routes | NOT PRESENT |
| File upload/storage | NOT PRESENT |
| CI/CD configuration | NOT PRESENT |
| `.env` file (secrets) | NOT PRESENT (`.env*` gitignored) |
| Git repository | NOT INITIALIZED |

---

## 3. ARCHITECTURE ASSESSMENT

### Current Architecture (Frontend-Only)

```
Browser (React SPA)
└── StoreContext (React Context + useState/useEffect)
    └── localStorage (key: alimodes_app_state_v2) — sole persistence layer
```

**Data flow:** All CRUD operations mutate React state, which is then synced to `localStorage` via a `useEffect` watcher. On page load, state is rehydrated from `localStorage` or falls back to `INITIAL_*` constants from `seedData.ts`.

**Routing:** Client-side only via `StoreContext.route` state variable + `navigate()` function. No browser history API, no URL synchronization, no deep linking.

**Authentication:** None. The admin logout button shows a toast and navigates to home; no login exists, no session, no role checks.

**Payments:** Fully simulated. `handleFinalSubmit()` in `SiteCheckout.tsx` generates a random order ID (`#ALM-${Math.floor(1086 + Math.random() * 900)}`), calls `createOrder()` (local state only), and shows a success screen. No server call, no payment provider, no verification.

**File uploads:** `FileReader.readAsDataURL()` converts images to Base64 data URLs stored in local state and localStorage. No actual file storage, no size/type validation beyond the HTML `accept` attribute.

---

## 4. COMPONENT-BY-COMPONENT ASSESSMENT

### Site Pages (Public)

| Page | Implementation Status | Notes |
|------|----------------------|-------|
| `SiteHome` | Visual only | Hero + project cards. "Buy" buttons add to local cart. No real checkout. |
| `SiteWork` | Visual only | Portfolio grid + template catalog. "Add to cart" is localStorage only. |
| `SiteAbout` | Visual only | Static content from `CMSData`. No dynamic content. |
| `SiteServices` | Visual only | Static service cards. "Order" buttons navigate to contact. |
| `SiteContact` | Partial | Form submits to `addInquiry()` (local state only). No email, no API. |
| `SiteCheckout` | Visual only | 3-step cart/checkout. All calculations client-side. Order created locally only. |

### Admin Pages

| Page | Implementation Status | Notes |
|------|----------------------|-------|
| `AdminDashboard` | Visual only | KPI cards with hardcoded demo numbers + offsets. Chart is static data. |
| `AdminProducts` | Partial | CRUD on local product array. Delete works locally. No server persistence. |
| `AdminProductEditor` | Partial | Full product form. Image upload converts to Base64 via FileReader. Save is local only. |
| `AdminCategories` | Partial | CRUD on local category array. |
| `AdminOrders` | Partial | Order list + approve/reject. Status changes are local state only. |
| `AdminCustomers` | Partial | Customer list + block/toggle. Local state only. |
| `AdminDiscounts` | Partial | Discount CRUD. Local state only. |
| `AdminCMS` | Partial | CMS content editing. Publish is local state only. |
| `AdminPaymentSettings` | Partial | Card-to-card settings + customer receipt preview. Creates local orders. |
| `AdminSettings` | Partial | Store settings + SEO. Local state only. |

### Context / State

| Item | Implementation Status | Notes |
|------|----------------------|-------|
| `StoreContext` | Implemented (local-only) | All state in React `useState`. Persisted to localStorage. |
| Cart | Implemented (local-only) | Default cart pre-seeded with 2 items. No server validation. |
| Auth | NOT IMPLEMENTED | No login, no session, no roles, no authorization. |

---

## 5. DATA FLOW ANALYSIS

### Write Operations (All Local-Only)

1. `saveProduct(product)` → `setProducts()` → `useEffect` → `localStorage.setItem()`
2. `createOrder(order)` → `setOrders()` → `useEffect` → `localStorage.setItem()`
3. `updateOrder(id, patch)` → `setOrders()` → `useEffect` → `localStorage.setItem()`
4. `saveDiscount(discount)` → `setDiscounts()` → `useEffect` → `localStorage.setItem()`
5. `updateCms(patch)` → `setCms()` → `useEffect` → `localStorage.setItem()`
6. `updatePaymentSettings(patch)` → `setPaymentSettings()` → `useEffect` → `localStorage.setItem()`
7. `updateStoreSettings(patch)` → `setStoreSettings()` → `useEffect` → `localStorage.setItem()`
8. `addInquiry(inq)` → `setInquiries()` → `useEffect` → `localStorage.setItem()`

### Read Operations

On mount, `loadInitialState()` reads `localStorage.getItem('alimodes_app_state_v2')`. If present and valid, parses and uses it. Otherwise falls back to `INITIAL_*` seed data.

---

## 6. SECURITY FINDINGS (PRELIMINARY)

| # | Severity | Finding | Location |
|---|----------|---------|----------|
| S1 | CRITICAL | No authentication or authorization. Anyone can access admin routes. | `src/App.tsx`, `src/pages/admin/*` |
| S2 | CRITICAL | All data in localStorage — client-side only, no server validation, easily tampered. | `src/context/StoreContext.tsx` |
| S3 | CRITICAL | Payment amounts calculated entirely on client. `finalAmount` can be manipulated via DevTools. | `src/pages/site/SiteCheckout.tsx:89-90` |
| S4 | CRITICAL | Order IDs generated client-side with `Math.random()`. Predictable, no uniqueness guarantee. | `src/pages/site/SiteCheckout.tsx:159` |
| S5 | HIGH | Card numbers and payment settings stored in localStorage (PII/financial data). | `seedData.ts`, `StoreContext.tsx` |
| S6 | HIGH | Image uploads stored as Base64 data URLs in localStorage (no size limits, no validation). | `AdminProductEditor.tsx:227-234`, `SiteCheckout.tsx:127-138` |
| S7 | MEDIUM | No CSRF protection (no backend yet, but required when API added). | N/A |
| S8 | MEDIUM | No rate limiting on any operation. | N/A |
| S9 | MEDIUM | No input validation beyond HTML5 attributes. | Various form components |
| S10 | LOW | `.env*` gitignored but `.env.example` committed with placeholder values. | `.env.example` |

---

## 7. KEY ISSUES REQUIRING IMPLEMENTATION

1. **No backend exists.** Express is listed as a dependency but no server file exists.
2. **No database.** No PostgreSQL, no ORM, no migrations.
3. **No authentication.** Admin area is completely open.
4. **No payment integration.** All payments simulated.
5. **No file storage.** Images stored as Base64 in localStorage.
6. **No tests.** Zero test coverage.
7. **No lockfile.** Dependency versions not pinned.
8. **No git repository.** No version control initialized.

---

## 8. PRESERVABLE ASSETS

The following should be preserved during reconstruction:

- Visual identity (Tailwind design tokens, colors, typography, RTL layout)
- Component structure (PublicLayout, AdminLayout, SafeImage)
- All page components and their visual design
- `types.ts` interfaces (can be extended for DB models)
- `formatters.ts` utility functions
- `seedData.ts` as development seed data source
- Design references in `design/` directory

---

## 9. CONCLUSION

The ALIMODES application is a **complete frontend visual implementation** with **zero backend functionality**. Every data operation is localStorage-based. Before any production deployment, a full backend stack (Node.js API, PostgreSQL, authentication, authorization, payment integration, file storage) must be built. The frontend can be largely preserved with incremental hardening (loading states, error boundaries, accessibility improvements, server-side validation integration).
