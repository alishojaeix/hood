import { Request, Response } from 'express';
import { config } from '../config/index.js';
import { query, transaction } from '../utils/db.js';
import { auditService } from '../services/auditService.js';

/**
 * Test-only payment adapter for local development verification.
 *
 * SECURITY RESTRICTIONS:
 * - Only available when config.isLocalTestEnvironment is true, which requires
 *   ALL of: HOOD_TEST_ADAPTER_ENABLED=true, NODE_ENV !== production, no
 *   Vercel/CI indicators, and DATABASE_URL pointing to localhost.
 * - Requires authenticated customer session (authenticate + authorize('customer')).
 * - Never trusts client-submitted payment status; order status transitions are
 *   performed server-side inside a transaction.
 * - Verifies order ownership by matching the authenticated user's email against
 *   the customer email on the order.
 * - Prevents duplicate payment confirmation (rejects already-paid orders).
 * - Records the payment source as 'test_adapter' for audit traceability.
 * - Does not touch the product ZIP, LICENSE, or any production payment path.
 */
export class TestPaymentController {
  confirmTestPayment = async (req: Request, res: Response): Promise<void> => {
    // Defense-in-depth: reject unless strictly local test environment.
    // Even if HOOD_TEST_ADAPTER_ENABLED=true is set elsewhere, the adapter
    // remains unavailable on Vercel, CI, remote hosts, or remote databases.
    if (!config.isLocalTestEnvironment) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
      return;
    }

    try {
      const { orderId } = req.body ?? {};
      const userId = (req as any)?.user?.id;
      const userEmail = (req as any)?.user?.email;
      const userRole = (req as any)?.user?.role;

      if (!userId || userRole !== 'customer') {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Customer authentication required' } });
        return;
      }

      if (!orderId || typeof orderId !== 'string') {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'orderId is required' } });
        return;
      }

      // Verify order exists and retrieve customer email for ownership check.
      const orderResult = await query(
        `SELECT o.id, o.order_number, o.total_toman, o.payment_status, o.order_status,
                o.customer_id, o.user_id, c.email as customer_email
         FROM orders o
         JOIN customers c ON c.id = o.customer_id
         WHERE o.id = $1`,
        [orderId]
      );

      if (!orderResult.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      const order = orderResult.rows[0];

      // Verify the authenticated customer owns this order (user ID match).
      // Enforced by authenticated users.id + order.user_id, not email.
      if (!userId || order.user_id !== userId) {
        res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Order does not belong to this customer' } });
        return;
      }

      // Prevent duplicate payment confirmation.
      if (order.payment_status === 'paid') {
        res.status(400).json({ error: { code: 'ALREADY_PAID', message: 'Order is already paid' } });
        return;
      }

      // Verify the order is in a payable state.
      if (order.order_status !== 'reviewing') {
        res.status(400).json({
          error: { code: 'INVALID_STATE', message: `Order is in ${order.order_status} state, cannot be paid` },
        });
        return;
      }

      // Use existing server-side transaction logic to mark the order paid.
      // This mirrors paymentController.verifyPayment's DB updates but is
      // gated behind the test adapter and customer authorization.
      const orderUserId = order.user_id ?? null;

      // Purchase entitlement check: reject if user already owns this product.
      if (orderUserId) {
        const itemsResult = await query(
          'SELECT product_id FROM order_items WHERE order_id = $1',
          [orderId]
        );
        const productIds = itemsResult.rows.map((r) => r.product_id);
        if (productIds.length > 0) {
          const existing = await query(
            `SELECT 1 FROM customer_purchases
             WHERE user_id = $1 AND product_id = ANY($2::uuid[])
             LIMIT 1`,
            [orderUserId, productIds]
          );
          if (existing.rows.length > 0) {
            res.status(409).json({
              error: {
                code: 'PRODUCT_ALREADY_PURCHASED',
                message: 'You have already purchased this product.',
              },
            });
            return;
          }
        }
      }

      await transaction(async (client) => {
        await client.query(
          `UPDATE payments
           SET status = 'paid', callback_verified = true, verified_at = CURRENT_TIMESTAMP,
               raw_callback = $2, updated_at = CURRENT_TIMESTAMP
           WHERE order_id = $1 AND status != 'paid'`,
          [orderId, JSON.stringify({ source: 'test_adapter', confirmed_at: new Date().toISOString() })]
        );
        await client.query(
          `UPDATE orders
           SET payment_status = 'paid', order_status = 'completed', updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [orderId]
        );

        // Atomically record purchase entitlements for all items in this order.
        if (orderUserId) {
          const itemsResult = await client.query(
            'SELECT product_id FROM order_items WHERE order_id = $1',
            [orderId]
          );
          for (const row of itemsResult.rows) {
            await client.query(
              `INSERT INTO customer_purchases (user_id, product_id, order_id)
               VALUES ($1, $2, $3)`,
              [orderUserId, row.product_id, orderId]
            );
          }
        }
      });

      await auditService.log({
        actorId: userId,
        action: 'payment.test_adapter.confirm',
        entityType: 'order',
        entityId: orderId,
        oldValues: { payment_status: order.payment_status, order_status: order.order_status },
        newValues: { payment_status: 'paid', order_status: 'completed', source: 'test_adapter' },
        ipAddress: req.ip ?? null,
      });

      res.status(200).json({
        data: {
          status: 'verified',
          orderId,
          orderNumber: order.order_number,
          source: 'test_adapter',
        },
      });
    } catch (error: any) {
      console.error('[testPayment.confirmTestPayment]', error);
      res.status(500).json({ error: { code: 'PAYMENT_ERROR', message: 'Failed to confirm test payment' } });
    }
  };
}

export const testPaymentController = new TestPaymentController();

