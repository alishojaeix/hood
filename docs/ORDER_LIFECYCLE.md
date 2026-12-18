# ORDER LIFECYCLE — ALIMODES / HOOD

**Project:** ALIMODES  
**Date:** 2026-12-17

---

## 1. ORDER STATE MACHINE

The order lifecycle uses two separate status tracks: **Order Status** and **Payment Status**. They are independent and transition separately.

### Order Status Transitions

```
reviewing → completed
reviewing → suspended
reviewing → cancelled
suspended → reviewing
suspended → cancelled
```

| From | To | Condition |
|------|----|-----------|
| reviewing | completed | Order fulfilled |
| reviewing | suspended | Order on hold |
| reviewing | cancelled | Order cancelled |
| suspended | reviewing | Hold released |
| suspended | cancelled | Order cancelled while suspended |

### Payment Status Transitions

```
pending → pending_receipt → paid
pending → paid
pending_receipt → paid
```

| From | To | Condition |
|------|----|-----------|
| pending | pending_receipt | Card-to-card: customer needs to upload receipt |
| pending | paid | Online payment verified |
| pending_receipt | paid | Admin verified receipt |

### Shipping Status Transitions

```
waiting_approval → queued → delivered
waiting_approval → not_sent
```

---

## 2. ORDER CREATION FLOW

1. Customer adds products to cart
2. Customer enters customer information (name, phone, address)
3. Server validates:
   - Products exist and are in stock
   - Prices match database (server-side calculation)
   - Discounts are valid and not expired
4. Server creates order with `order_status: reviewing`, `payment_status: pending`
5. Server generates `order_number` (UUID-based, server-side)
6. Server creates payment record

---

## 3. ORDER STATE PROTECTIONS

### Idempotency
- Order creation accepts `idempotency_key` parameter
- If an order with the same key exists, it's returned instead of creating a duplicate
- Prevents double-submission and replay attacks

### Server-Side Price Calculation
- Order totals are calculated server-side, never trusted from client
- Product prices are looked up from the database
- Discounts are validated server-side (expiration, usage limits, minimum purchase)

### State Transition Validation
- Invalid transitions are rejected with `400 INVALID_TRANSITION`
- Order status and payment status are validated independently
- Cannot skip states (e.g., `pending` → `paid` without `pending_receipt` for card-to-card)

---

## 4. ORDER ENDPOINTS

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| POST | `/api/orders` | Create order (with idempotency) | Public |
| GET | `/api/orders` | List orders (filtered, paginated) | Admin/Support |
| GET | `/api/orders/:id` | Get order detail | Admin/Support |
| GET | `/api/orders/number/:orderNumber` | Get order by number | Public |
| PATCH | `/api/orders/:id/status` | Update order status | Admin/Editor |

---

## 5. SEPARATION OF CONCERNS

| Concern | Managed By |
|---------|------------|
| Order creation | Order controller (server-side validation) |
| Order status | Order controller `updateStatus` (state machine enforced) |
| Payment status | Payment controller (server-to-server verification) |
| Shipping status | Admin (manual update) |
| Price calculation | Server (product prices from database) |
| Discount validation | Server (expiration, limits, minimum purchase) |

---

## 6. ORDER ITEM SNAPSHOTS

Each order item stores a snapshot of product data at order time:
- Product name, model, SKU
- Unit price (locked at order time)
- Quantity
- Additional snapshot data (JSONB)

This ensures order totals remain correct even if product prices change later.

---

## 7. PROHIBITED TRANSITIONS

| Transition | Reason |
|------------|--------|
| `reviewing` → `delivered` | Invalid shipping status |
| `pending` → `paid` (card-to-card) | Requires receipt verification first |
| `cancelled` → any | Cancelled orders are final |
| `completed` → any | Completed orders are final |
| Client-set payment status | Never trusted; server-only |

---

## 8. AUDIT LOGGING

All order status changes are audited with:
- Actor ID (admin who made the change)
- Previous and new status values
- Timestamp and IP address
- Stored in `audit_logs` table
