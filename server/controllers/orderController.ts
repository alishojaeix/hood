import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { randomBytes } from 'crypto';
import { orderRepository } from '../repositories/orderRepository.js';
import { auditService } from '../services/auditService.js';
import { mapOrderToApi } from '../utils/apiMappers.js';
import { query, transaction } from '../utils/db.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';

// Valid order status transitions
const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  reviewing: ['completed', 'suspended', 'cancelled'],
  completed: [],
  suspended: ['reviewing', 'cancelled'],
  cancelled: [],
};

// Valid payment status transitions
const VALID_PAYMENT_TRANSITIONS: Record<string, string[]> = {
  pending: ['pending_receipt', 'paid'],
  pending_receipt: ['paid'],
  paid: [],
};

const VALID_ORDER_STATUSES = ['reviewing', 'completed', 'suspended', 'cancelled'];
const VALID_PAYMENT_STATUSES = ['pending', 'pending_receipt', 'paid'];
const VALID_SHIPPING_STATUSES = ['waiting_approval', 'delivered', 'queued', 'not_sent'];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function pickDefined(source: Record<string, any>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined) return source[key];
  }
  return undefined;
}

function toOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

function toIntegerToman(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (!Number.isInteger(n) || n < 0) return 0;
  return n;
}

function generateOrderNumber(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `ALM-${stamp}-${suffix}`;
}

// Maximum quantity per line item in a public checkout order.
// Based on inventory constraints and abuse-prevention: a single customer
// checkout should never order more than 100 units of one product.
const MAX_ORDER_QUANTITY = 100;

function validateQuantity(value: unknown): { ok: true; quantity: number } | { ok: false; reason: string } {
  const n = Number(value);
  if (!Number.isFinite(n)) return { ok: false, reason: 'non-numeric' };
  if (!Number.isInteger(n)) return { ok: false, reason: 'not-integer' };
  if (n < 1) return { ok: false, reason: 'below-minimum' };
  if (n > MAX_ORDER_QUANTITY) return { ok: false, reason: 'exceeds-maximum' };
  return { ok: true, quantity: n };
}

interface OrderItemInput {
  productId: string | null;
  productName: string;
  productModel: string | null;
  productSku: string | null;
  quantity: number;
  unitPriceToman: number;
  snapshot: unknown;
}

function extractOrderItems(body: Record<string, any>): OrderItemInput[] {
  const items: OrderItemInput[] = [];
  if (Array.isArray(body.items)) {
    for (const raw of body.items) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, any>;
      const productName = toOptionalString(
        pickDefined(item, ['productName', 'product_name', 'name'])
      );
      if (!productName) continue;
      const quantityRaw = pickDefined(item, ['quantity', 'qty']);
      const unitPriceTomanRaw = pickDefined(item, ['unitPriceToman', 'unit_price_toman']);
      const unitPriceRaw = pickDefined(item, ['unitPrice', 'unit_price']);
      const unitPriceToman =
        unitPriceTomanRaw !== undefined
          ? toIntegerToman(unitPriceTomanRaw)
          : unitPriceRaw !== undefined
            ? toIntegerToman(unitPriceRaw)
            : 0;
      const productId = toOptionalString(
        pickDefined(item, ['productId', 'product_id', 'id'])
      );
      items.push({
        productId: productId && UUID_REGEX.test(productId) ? productId : null,
        productName,
        productModel: toOptionalString(pickDefined(item, ['productModel', 'product_model', 'model'])),
        productSku: toOptionalString(pickDefined(item, ['productSku', 'product_sku', 'sku'])),
        quantity: quantityRaw as number,
        unitPriceToman,
        snapshot: item,
      });
    }
  }

  if (items.length === 0) {
    const productName = toOptionalString(
      pickDefined(body, ['productName', 'product_name'])
    );
    if (productName) {
      const quantityRaw = pickDefined(body, ['quantity']);
      items.push({
        productId: null,
        productName,
        productModel: null,
        productSku: null,
        quantity: quantityRaw as number,
        unitPriceToman: 0,
        snapshot: null,
      });
    }
  }

  return items;
}

export class OrderController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const { search, orderStatus, paymentStatus, page, limit } = req.query;

      const filters: any = {};
      if (search) filters.search = String(search);
      if (orderStatus) filters.orderStatus = String(orderStatus);
      if (paymentStatus) filters.paymentStatus = String(paymentStatus);

      const pageNum = Math.max(1, page ? parseInt(String(page), 10) || 1 : 1);
      const limitNum = Math.min(200, Math.max(1, limit ? parseInt(String(limit), 10) || 20 : 20));

      const result = await orderRepository.searchAndPaginate(filters, pageNum, limitNum);
      res.status(200).json({
        data: result.data.map((o) => mapOrderToApi(o)),
        total: result.total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(result.total / limitNum),
      });
    } catch (error: any) {
      console.error('[order.getAll]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load orders' } });
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const order = await orderRepository.findById(req.params.id);
      if (!order) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }
      res.status(200).json({ data: mapOrderToApi(order) });
    } catch (error: any) {
      console.error('[order.getById]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load order' } });
    }
  };

  getByOrderNumber = async (req: Request, res: Response): Promise<void> => {
    try {
      const order = await orderRepository.findByOrderNumber(req.params.orderNumber);
      if (!order) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }
      res.status(200).json({ data: mapOrderToApi(order) });
    } catch (error: any) {
      console.error('[order.getByOrderNumber]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load order' } });
    }
  };

  /** GET /api/orders/me — authenticated customer's own orders. */
  getMine = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user || req.user.role !== 'customer') {
        res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Customer access required' } });
        return;
      }
      const { page, limit } = req.query;
      const pageNum = Math.max(1, page ? parseInt(String(page), 10) || 1 : 1);
      const limitNum = Math.min(200, Math.max(1, limit ? parseInt(String(limit), 10) || 20 : 20));
      const offset = (pageNum - 1) * limitNum;

      const result = await query(
        `SELECT o.*,
          COALESCE(
            (SELECT string_agg(oi.product_name, ' + ' ORDER BY oi.created_at)
             FROM order_items oi WHERE oi.order_id = o.id),
            ''
          ) AS product_name,
          COALESCE(
            (SELECT SUM(oi.quantity)::int FROM order_items oi WHERE oi.order_id = o.id),
            0
          ) AS quantity
         FROM orders o
         WHERE o.user_id = $1
         ORDER BY o.created_at DESC
         LIMIT $2 OFFSET $3`,
        [req.user.id, limitNum, offset]
      );
      const countResult = await query(
        'SELECT COUNT(*) FROM orders o WHERE o.user_id = $1',
        [req.user.id]
      );
      const total = parseInt(countResult.rows[0].count, 10);
      res.status(200).json({
        data: result.rows.map((row) => mapOrderToApi(toCamelCaseObject(row))),
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      });
    } catch (error: any) {
      console.error('[order.getMine]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load orders' } });
    }
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const orderStatusRaw = pickDefined(body, ['orderStatus', 'order_status']);
      const paymentStatusRaw = pickDefined(body, ['paymentStatus', 'payment_status']);
      const shippingStatusRaw = pickDefined(body, ['shippingStatus', 'shipping_status']);

      const orderStatus = orderStatusRaw !== undefined ? String(orderStatusRaw) : undefined;
      const paymentStatus = paymentStatusRaw !== undefined ? String(paymentStatusRaw) : undefined;
      const shippingStatus =
        shippingStatusRaw !== undefined ? String(shippingStatusRaw) : undefined;

      if (orderStatus !== undefined && !VALID_ORDER_STATUSES.includes(orderStatus)) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: `Invalid order status: ${orderStatus}` },
        });
        return;
      }
      if (paymentStatus !== undefined && !VALID_PAYMENT_STATUSES.includes(paymentStatus)) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: `Invalid payment status: ${paymentStatus}` },
        });
        return;
      }
      if (shippingStatus !== undefined && !VALID_SHIPPING_STATUSES.includes(shippingStatus)) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: `Invalid shipping status: ${shippingStatus}` },
        });
        return;
      }

      const existing = await orderRepository.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      // Validate order status transition
      if (orderStatus && orderStatus !== existing.orderStatus) {
        const allowed = VALID_ORDER_TRANSITIONS[existing.orderStatus] ?? [];
        if (!allowed.includes(orderStatus)) {
          res.status(400).json({
            error: {
              code: 'INVALID_TRANSITION',
              message: `Cannot transition order from ${existing.orderStatus} to ${orderStatus}`,
            },
          });
          return;
        }
      }

      // Validate payment status transition. Rejecting a receipt resets a
      // pending_receipt payment back to pending as part of cancelling the order.
      const isReceiptRejection =
        paymentStatus === 'pending' &&
        existing.paymentStatus === 'pending_receipt' &&
        orderStatus === 'cancelled';
      if (paymentStatus && paymentStatus !== existing.paymentStatus && !isReceiptRejection) {
        const allowed = VALID_PAYMENT_TRANSITIONS[existing.paymentStatus] ?? [];
        if (!allowed.includes(paymentStatus)) {
          res.status(400).json({
            error: {
              code: 'INVALID_TRANSITION',
              message: `Cannot transition payment from ${existing.paymentStatus} to ${paymentStatus}`,
            },
          });
          return;
        }
      }

      const updateData: Record<string, unknown> = {};
      if (orderStatus !== undefined) updateData.orderStatus = orderStatus;
      if (paymentStatus !== undefined) updateData.paymentStatus = paymentStatus;
      if (shippingStatus !== undefined) updateData.shippingStatus = shippingStatus;

      const adminNoteRaw = pickDefined(body, ['adminNote', 'admin_note']);
      if (adminNoteRaw !== undefined) {
        updateData.adminNote = adminNoteRaw == null ? '' : String(adminNoteRaw);
      }
      const trackingNumberRaw = pickDefined(body, ['trackingNumber', 'tracking_number']);
      if (trackingNumberRaw !== undefined) {
        updateData.trackingNumber = trackingNumberRaw == null ? null : String(trackingNumberRaw);
      }
      const destinationCardRaw = pickDefined(body, ['destinationCard', 'destination_card']);
      if (destinationCardRaw !== undefined) {
        updateData.destinationCard =
          destinationCardRaw == null ? null : String(destinationCardRaw);
      }
      const receiptFileNameRaw = pickDefined(body, ['receiptFileName', 'receipt_file_name']);
      if (receiptFileNameRaw !== undefined) {
        updateData.receiptFileName =
          receiptFileNameRaw == null ? null : String(receiptFileNameRaw);
      }
      const receiptPreviewUrlRaw = pickDefined(body, ['receiptPreviewUrl', 'receipt_preview_url']);
      if (receiptPreviewUrlRaw !== undefined) {
        updateData.receiptPreviewUrl =
          receiptPreviewUrlRaw == null ? null : String(receiptPreviewUrlRaw);
      }

      const order = await orderRepository.update(req.params.id, updateData);
      if (!order) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'order.update_status',
        entityType: 'order',
        entityId: req.params.id,
        oldValues: {
          orderStatus: existing.orderStatus,
          paymentStatus: existing.paymentStatus,
          shippingStatus: existing.shippingStatus,
        },
        newValues: updateData,
        ipAddress: req.ip ?? null,
      });

      res.status(200).json({ data: mapOrderToApi(order) });
    } catch (error: any) {
      console.error('[order.updateStatus]', error);
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const idempotencyKeyRaw =
        pickDefined(body, ['idempotencyKey', 'idempotency_key']) ?? req.header('Idempotency-Key');
      const idempotencyKey = toOptionalString(idempotencyKeyRaw) ?? undefined;

      // Idempotency: check if order with this key already exists
      if (idempotencyKey) {
        const existing = await orderRepository.findByIdempotencyKey(idempotencyKey);
        if (existing) {
          res.status(200).json({ data: mapOrderToApi(existing) });
          return;
        }
      }

      const customerName = String(
        pickDefined(body, ['customerName', 'customer_name']) ?? ''
      ).trim();
      const customerPhone = String(
        pickDefined(body, ['customerPhone', 'customer_phone']) ?? ''
      ).trim();
      const customerAddress = String(
        pickDefined(body, ['customerAddress', 'customer_address']) ?? ''
      ).trim();

      if (!customerName || !customerPhone || !customerAddress) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'customerName, customerPhone and customerAddress are required',
          },
        });
        return;
      }

      // Authentication: only authenticated customer accounts may create orders.
      // The trusted identity comes from req.user.id (set by the authenticate middleware).
      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({
          error: { code: 'UNAUTHORIZED', message: 'Authentication required to place an order' },
        });
        return;
      }

      // Discount security: never trust client-supplied discountToman.
      // No server-authoritative discount mechanism is applied during public
      // order creation (the discount_codes table exists but is not wired into
      // checkout), so discount is always zero. This prevents clients from
      // fabricating discounts that reduce the order total below the subtotal.
      const discountToman = 0;

      // Extract items without coercing quantities or trusting client prices.
      const items = extractOrderItems(body);

      if (items.length === 0) {
        res.status(422).json({
          error: { code: 'VALIDATION_ERROR', message: 'At least one valid product is required' },
        });
        return;
      }

      // Reject duplicate product IDs inside the same order.
      const seenProductIds = new Set<string>();
      for (const item of items) {
        if (item.productId && seenProductIds.has(item.productId)) {
          res.status(422).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: `Duplicate product in order: ${item.productId}`,
            },
          });
          return;
        }
        if (item.productId) seenProductIds.add(item.productId);
      }

      // Strict server-side quantity validation before any database writes.
      for (const item of items) {
        const validation = validateQuantity(item.quantity);
        if (!validation.ok) {
          res.status(422).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: `Invalid quantity for product ${item.productName}: ${validation.reason}`,
            },
          });
          return;
        }
        item.quantity = validation.quantity;
      }

      // Digital template products: one unit per purchase. Reject quantity > 1.
      const MAX_DIGITAL_QUANTITY = 1;
      for (const item of items) {
        if (item.quantity > MAX_DIGITAL_QUANTITY) {
          res.status(422).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: `Quantity exceeds limit of ${MAX_DIGITAL_QUANTITY} for digital product ${item.productName}`,
            },
          });
          return;
        }
      }

      // Server-authoritative pricing: every product must resolve to a
      // published database record. Client-supplied unitPriceToman is never
      // used as a fallback. Unknown, missing, or unpublished products reject
      // the entire order before any database writes occur.
      const productIds = items.filter((item) => item.productId).map((item) => item.productId);
      const productRecords = new Map<
        string,
        { priceToman: number; status: string }
      >();
      if (productIds.length > 0) {
        const result = await query(
          'SELECT id, price_toman, status FROM products WHERE id = ANY($1::uuid[])',
          [productIds]
        );
        for (const row of result.rows) {
          productRecords.set(row.id, {
            priceToman: Number(row.price_toman),
            status: row.status,
          });
        }
      }

      for (const item of items) {
        if (!item.productId) {
          res.status(422).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: `Product ID is required for ${item.productName}`,
            },
          });
          return;
        }
        const product = productRecords.get(item.productId);
        if (!product) {
          res.status(422).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: `Product not found: ${item.productId}`,
            },
          });
          return;
        }
        if (product.status !== 'published') {
          res.status(422).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: `Product not available: ${item.productId}`,
            },
          });
          return;
        }
        item.unitPriceToman = product.priceToman;
      }

      // Purchase entitlement check: reject if the user already owns a successful
      // purchase of any requested product. This is a fast pre-check; the database
      // unique constraint on customer_purchases(user_id, product_id) is the final
      // backstop at payment time.
      const purchaseCheckResult = await query(
        `SELECT cp.user_id, cp.product_id
         FROM customer_purchases cp
         WHERE cp.user_id = $1
           AND cp.product_id = ANY($2::uuid[])`,
        [userId, productIds]
      );
      if (purchaseCheckResult.rows.length > 0) {
        const alreadyPurchased = purchaseCheckResult.rows.map((r) => r.product_id);
        res.status(409).json({
          error: {
            code: 'PRODUCT_ALREADY_PURCHASED',
            message: 'You have already purchased this product.',
            products: alreadyPurchased,
          },
        });
        return;
      }

      let authoritativeSubtotalToman = 0;
      for (const item of items) {
        authoritativeSubtotalToman += item.unitPriceToman * item.quantity;
      }
      const subtotalToman = Math.max(0, authoritativeSubtotalToman);
      // Discount is always zero; total equals the authoritative subtotal.
      const totalToman = subtotalToman;
      const combinedProductNames = items.map((item) => item.productName).join(' + ');
      const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

      const orderNumberInput = toOptionalString(pickDefined(body, ['orderNumber', 'order_number']));
      const orderNumber = orderNumberInput ?? generateOrderNumber();
      const currency = (toOptionalString(pickDefined(body, ['currency'])) ?? 'IRT').slice(0, 10);
      const paymentMethod = toOptionalString(pickDefined(body, ['paymentMethod', 'payment_method']));
      const shippingMethod = toOptionalString(
        pickDefined(body, ['shippingMethod', 'shipping_method'])
      );
      const trackingNumber = toOptionalString(
        pickDefined(body, ['trackingNumber', 'tracking_number'])
      );
      const destinationCard = toOptionalString(
        pickDefined(body, ['destinationCard', 'destination_card'])
      );
      const receiptFileName = toOptionalString(
        pickDefined(body, ['receiptFileName', 'receipt_file_name'])
      );
      const receiptPreviewUrl = toOptionalString(
        pickDefined(body, ['receiptPreviewUrl', 'receipt_preview_url'])
      );
      const adminNote = toOptionalString(pickDefined(body, ['adminNote', 'admin_note']));
      const customerEmail = toOptionalString(
        pickDefined(body, ['customerEmail', 'customer_email', 'email'])
      );

      // Server-authoritative initial statuses: a public checkout can never mark
      // itself paid/completed. Admin approval moves the order forward.
      const hasReceipt = Boolean(receiptFileName || receiptPreviewUrl);
      const paymentStatus = hasReceipt ? 'pending_receipt' : 'pending';
      const orderStatus = 'reviewing';
      const shippingStatus = 'waiting_approval';

      const orderRow = await transaction(async (client) => {
        // Resolve customer profile from the authenticated user's email.
        // The email comes from the server-verified JWT session, not from the client.
        const authenticatedEmail = (req as any).user?.email ?? null;
        let customerId: string | null = null;

        if (authenticatedEmail) {
          const customerResult = await client.query(
            'SELECT id FROM customers WHERE email = $1 LIMIT 1',
            [authenticatedEmail]
          );
          if (customerResult.rows[0]) {
            customerId = customerResult.rows[0].id;
          } else {
            const insertedCustomer = await client.query(
              `INSERT INTO customers
                (name, phone, email, tier, status, order_count, total_spent_toman, last_order_date)
               VALUES ($1, $2, $3, $4, 'active', 0, 0, CURRENT_TIMESTAMP)
               RETURNING id`,
              [customerName, customerPhone, authenticatedEmail, null]
            );
            customerId = insertedCustomer.rows[0].id;
          }
        } else {
          // Fallback: look up by phone (legacy path for orders created before auth requirement)
          const customerResult = await client.query(
            'SELECT id FROM customers WHERE phone = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
            [customerPhone]
          );
          if (customerResult.rows[0]) {
            customerId = customerResult.rows[0].id;
            await client.query(
              `UPDATE customers
               SET name = COALESCE(NULLIF($2, ''), name),
                   email = COALESCE($3, email),
                   order_count = order_count + 1,
                   total_spent_toman = total_spent_toman + $4,
                   last_order_date = CURRENT_TIMESTAMP,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = $1`,
              [customerId, customerName, customerEmail, totalToman]
            );
          } else {
            const insertedCustomer = await client.query(
              `INSERT INTO customers
                (name, phone, email, tier, status, order_count, total_spent_toman, last_order_date)
               VALUES ($1, $2, $3, $4, 'active', 1, $5, CURRENT_TIMESTAMP)
               RETURNING id`,
              [customerName, customerPhone, customerEmail, null, totalToman]
            );
            customerId = insertedCustomer.rows[0].id;
          }
        }

        const insertedOrder = await client.query(
          `INSERT INTO orders
            (order_number, user_id, customer_id, customer_name, customer_phone, customer_address,
             subtotal_toman, discount_toman, total_toman, currency, payment_status, order_status,
             shipping_status, payment_method, shipping_method, tracking_number, destination_card,
             receipt_file_name, receipt_preview_url, admin_note, idempotency_key)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
           RETURNING *`,
          [
            orderNumber,
            userId,
            customerId,
            customerName,
            customerPhone,
            customerAddress,
            subtotalToman,
            discountToman,
            totalToman,
            currency,
            paymentStatus,
            orderStatus,
            shippingStatus,
            paymentMethod,
            shippingMethod,
            trackingNumber,
            destinationCard,
            receiptFileName,
            receiptPreviewUrl,
            adminNote,
            idempotencyKey ?? null,
          ]
        );

        const createdOrder = insertedOrder.rows[0];
        for (const item of items) {
          await client.query(
            `INSERT INTO order_items
              (order_id, product_id, product_name, product_model, product_sku, quantity, unit_price_toman, snapshot_data)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [
              createdOrder.id,
              item.productId,
              item.productName,
              item.productModel,
              item.productSku,
              item.quantity,
              item.unitPriceToman,
              item.snapshot ? JSON.stringify(item.snapshot) : null,
            ]
          );
        }

        return createdOrder;
      });

      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'order.create',
        entityType: 'order',
        entityId: orderRow.id,
        oldValues: null,
        newValues: { orderNumber, totalToman },
        ipAddress: req.ip ?? null,
      });

      const mappedOrder = mapOrderToApi({
        ...orderRow,
        product_name: combinedProductNames,
        quantity: totalQuantity,
      });
      res.status(201).json({ data: mappedOrder });
    } catch (error: any) {
      console.error('[order.create]', error);
      res.status(500).json({ error: { code: 'CREATE_ERROR', message: 'Failed to create order' } });
    }
  };
}

export const orderController = new OrderController();


