# TESTING — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. TEST STRATEGY

The ALIMODES application uses a layered testing approach:

| Layer | Tool | Scope |
|-------|------|-------|
| Unit | Vitest | Business logic, validation, state machines |
| Integration | Vitest + Supertest | API routes, controllers, services (mocked DB) |
| E2E | Playwright (planned) | Full user journeys (browser not available) |

---

## 2. TEST FILES

| File | Type | Tests |
|------|------|-------|
| `tests/unit/business-logic.test.ts` | Unit | Order state machine, price calculation, discount validation, file validation |
| `tests/integration/auth-logic.test.ts` | Integration | Auth service registration/login, order/payment state machines, idempotency |

---

## 3. TEST RESULTS

```
Test Files  2 passed (2)
Tests  36 passed (36)
Duration  824ms
```

### Unit Tests (27)
| Test Suite | Tests | Status |
|------------|-------|--------|
| Order State Machine | 7 | PASS |
| Price Calculation | 4 | PASS |
| Discount Validation | 5 | PASS |
| File Validation | 5 | PASS |
| Order/Payment State Machine | 4 | PASS |
| Idempotency | 2 | PASS |

### Integration Tests (9)
| Test Suite | Tests | Status |
|------------|-------|--------|
| Auth Service - Registration | 2 | PASS |
| Auth Service - Login | 2 | PASS |
| Order State Machine | 2 | PASS |
| Payment Status Machine | 1 | PASS |
| Idempotency | 2 | PASS |

---

## 4. TEST COMMANDS

```bash
# Run all tests
npm run test

# Run tests in watch mode
npm run test:watch
```

---

## 5. TEST GAPS (Require Database)

The following tests require a real PostgreSQL database and are not yet implemented:

| Test Type | Coverage | Blocker |
|-----------|----------|---------|
| Backend integration (Supertest) | Auth, products, orders, payments, discounts, CMS, inquiries, audit logging | No PostgreSQL instance |
| Frontend component tests | Auth state, protected routes, product loading, cart, checkout | No browser test runner |
| E2E tests | Full customer and admin journeys | Playwright not installed, no browser available |

---

## 6. TEST EXCLUSIONS

- `node_modules` — dependencies
- `dist` — build output
- `server/uploads` — uploaded files

---

## 7. CONTINUOUS INTEGRATION

Tests should be run on every commit:
1. TypeScript check (`npm run lint`)
2. Unit tests (`npm run test`)
3. Production build (`npm run build`)
4. Backend integration tests (requires database)
5. Dependency audit (`npm audit`)

---

## 8. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| No PostgreSQL for integration tests | Provision database, update tests to connect |
| No Playwright for E2E | Install Playwright, configure browser |
| No frontend test renderer | Install @testing-library/react |
