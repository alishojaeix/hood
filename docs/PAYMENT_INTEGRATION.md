# PAYMENT INTEGRATION — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. PAYMENT ARCHITECTURE

The ALIMODES application uses a payment provider abstraction that supports:

1. **Card-to-Card (manual)** — Customer transfers funds to a designated bank account, uploads a receipt, admin verifies manually
2. **Payment Gateway (future)** — Real payment gateway integration (sandbox/test mode available)

---

## 2. PAYMENT PROVIDER ABSTRACTION

The payment layer separates:
- Payment request creation (server-side)
- Payment verification (server-to-server)
- Receipt submission and verification
- Payment status persistence

**Rule:** An order must NEVER become paid based on frontend state. Only trusted server-side verification can establish successful payment.

---

## 3. PAYMENT ENDPOINTS

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/api/payments/create` | Create payment request | Public |
| POST | `/api/payments/callback/:reference` | Provider callback (webhook) | Public |
| GET | `/api/payments/status/:orderId` | Get payment status | Public |
| POST | `/api/payments/receipts/:orderId` | Upload payment receipt | Authenticated |
| POST | `/api/payments/receipts/:receiptId/verify` | Approve/reject receipt | Admin |

---

## 4. CARD-TO-CARD PAYMENT FLOW

### Step 1: Order Creation
Customer creates an order through the checkout flow. The server validates products, quantities, prices, and discounts server-side.

### Step 2: Payment Request
Client calls `POST /api/payments/create` with `orderId`, `amountCents`, `currency`, and `provider` (`card_to_card`). The server:
1. Verifies the order exists
2. Validates `amountCents` matches `order.total_cents`
3. Creates a payment record with status `pending`
4. Returns `providerReference`

### Step 3: Receipt Upload
Customer uploads a payment receipt image via `POST /api/payments/receipts/:orderId`. The server:
1. Validates file type (PNG, JPEG only)
2. Validates file size (5 MB max)
3. Stores the file and metadata in `payment_receipts` table
4. Updates order with receipt information

### Step 4: Admin Verification
Admin reviews the receipt via `POST /api/payments/receipts/:receiptId/verify`:
- **Approved:** Order payment_status → `paid`, order_status → `completed`
- **Rejected:** Order payment_status → `pending`, order_status → `cancelled`

---

## 5. PAYMENT GATEWAY FLOW (FUTURE)

When a real payment gateway is configured:

1. Client calls `POST /api/payments/create` with `provider: 'gateway'`
2. Server creates payment record and returns `providerReference`
3. Client redirects to provider payment page
4. Provider calls `POST /api/payments/callback/:reference` (webhook)
5. Server verifies the callback server-to-server:
   - Validates amount matches order total
   - Validates currency
   - Validates order ownership
   - Handles duplicate callbacks (idempotent)
6. Server updates payment and order status transactionally

---

## 6. PAYMENT SECURITY RULES

| Rule | Implementation |
|------|---------------|
| Server-side amount validation | `amountCents` must match `order.total_cents` |
| No client-trusted payment status | Only server verification can mark paid |
| Idempotent callbacks | Duplicate callbacks return `already_verified` |
| Transactional updates | Payment and order updated in same transaction |
| Receipt file validation | MIME type + size limits |
| Receipt privacy | Stored privately, accessed via authorized API |
| Manual card-to-card verification | Admin must approve receipt before order is paid |

---

## 7. PAYMENT STATES

| State | Description |
|-------|-------------|
| `pending` | Payment created, awaiting action |
| `pending_receipt` | Customer needs to upload receipt (card-to-card) |
| `paid` | Payment verified server-side |
| `failed` | Payment failed |
| `refunded` | Payment refunded |

---

## 8. PRODUCTION CONFIGURATION

When a real payment provider is configured:

1. Set provider API keys via environment variables
2. Configure webhook endpoint (`/api/payments/callback/:reference`)
3. Verify webhook signatures from provider
4. Set up sandbox/test mode for development
5. Mark production payments as configured only when credentials are verified

---

## 9. BLOCKERS

| Blocker | Required Action |
|---------|----------------|
| No payment provider credentials | Gateway integration not configured; card-to-card manual verification available |
| No webhook signature verification | Required when provider is configured |
