import { Request, Response } from 'express';
import { query, transaction } from '../utils/db.js';
import { auditService } from '../services/auditService.js';

export class PaymentController {
  createPaymentRequest = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId, amountToman, currency, provider } = req.body ?? {};

      // Verify order exists and belongs to user
      const orderResult = await query(
        'SELECT id, total_toman, currency, payment_status FROM orders WHERE id = $1',
        [orderId]
      );
      if (!orderResult.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      const order = orderResult.rows[0];
      if (order.payment_status === 'paid') {
        res.status(400).json({ error: { code: 'ALREADY_PAID', message: 'Order is already paid' } });
        return;
      }

      // Validate amount matches order total
      if (Number(amountToman) !== Number(order.total_toman)) {
        res
          .status(400)
          .json({ error: { code: 'AMOUNT_MISMATCH', message: 'Amount does not match order total' } });
        return;
      }

      // Create payment record
      const result = await query(
        `INSERT INTO payments (order_id, provider, amount_toman, currency, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [orderId, provider || 'card_to_card', Number(amountToman), currency || order.currency, 'pending']
      );

      res.status(201).json({
        data: {
          paymentId: result.rows[0].id,
          providerReference: result.rows[0].provider_reference,
          status: result.rows[0].status,
          amount: result.rows[0].amount_toman,
          currency: result.rows[0].currency,
        },
      });
    } catch (error: any) {
      console.error('[payment.createPaymentRequest]', error);
      res.status(500).json({ error: { code: 'PAYMENT_ERROR', message: 'Failed to create payment request' } });
    }
  };

  verifyPayment = async (req: Request, res: Response): Promise<void> => {
    try {
      const { reference } = req.params;
      const callbackData = req.body?.callbackData ?? {};

      type VerifyOutcome =
        | { kind: 'not_found' }
        | { kind: 'mismatch' }
        | { kind: 'already_verified'; orderId: string; orderNumber: string }
        | { kind: 'already_purchased'; orderId: string; orderNumber: string }
        | {
            kind: 'verified';
            orderId: string;
            orderNumber: string;
            paymentId: string;
            amountToman: number;
          };

      const outcome = await transaction<VerifyOutcome>(async (client) => {
        const paymentResult = await client.query(
           `SELECT p.*, o.id as order_id, o.order_number, o.total_toman, o.user_id
           FROM payments p
           JOIN orders o ON p.order_id = o.id
           WHERE p.provider_reference = $1 OR p.id::text = $1
           FOR UPDATE OF p`,
          [String(reference)]
        );
        if (!paymentResult.rows[0]) {
          return { kind: 'not_found' };
        }

        const payment = paymentResult.rows[0];

        // Idempotency: if already verified, return success
        if (payment.callback_verified) {
          return {
            kind: 'already_verified',
            orderId: payment.order_id,
            orderNumber: payment.order_number,
          };
        }

        // Verify amount matches
        if (Number(callbackData.amount) !== Number(payment.amount_toman)) {
          return { kind: 'mismatch' };
        }

        const userId = payment.user_id ?? null;

        // Purchase entitlement check: reject if user already owns this product.
        // Get product IDs from order items.
        if (userId) {
          const itemsResult = await client.query(
            'SELECT product_id FROM order_items WHERE order_id = $1',
            [payment.order_id]
          );
          const productIds = itemsResult.rows.map((r) => r.product_id);
          if (productIds.length > 0) {
            const existing = await client.query(
              `SELECT 1 FROM customer_purchases
               WHERE user_id = $1 AND product_id = ANY($2::uuid[])
               LIMIT 1`,
              [userId, productIds]
            );
            if (existing.rows.length > 0) {
              return {
                kind: 'already_purchased',
                orderId: payment.order_id,
                orderNumber: payment.order_number,
              };
            }
          }
        }

        await client.query(
          `UPDATE payments
           SET status = 'paid', callback_verified = true, verified_at = CURRENT_TIMESTAMP,
               raw_callback = $2, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [payment.id, JSON.stringify(callbackData)]
        );
        await client.query(
          `UPDATE orders
           SET payment_status = 'paid', order_status = 'completed', updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [payment.order_id]
        );

        // Atomically record purchase entitlements for all items in this order.
        if (userId) {
          const itemsResult = await client.query(
            'SELECT product_id FROM order_items WHERE order_id = $1',
            [payment.order_id]
          );
          for (const row of itemsResult.rows) {
            await client.query(
              `INSERT INTO customer_purchases (user_id, product_id, order_id)
               VALUES ($1, $2, $3)`,
              [userId, row.product_id, payment.order_id]
            );
          }
        }

        return {
          kind: 'verified',
          orderId: payment.order_id,
          orderNumber: payment.order_number,
          paymentId: payment.id,
          amountToman: Number(payment.amount_toman),
        };
      });

      if (outcome.kind === 'not_found') {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Payment not found' } });
        return;
      }
      if (outcome.kind === 'mismatch') {
        res.status(400).json({ error: { code: 'AMOUNT_MISMATCH', message: 'Amount mismatch' } });
        return;
      }
      if (outcome.kind === 'already_verified') {
        res.status(200).json({
          data: {
            status: 'already_verified',
            orderId: outcome.orderId,
            orderNumber: outcome.orderNumber,
          },
        });
        return;
      }
      if (outcome.kind === 'already_purchased') {
        res.status(409).json({
          error: {
            code: 'PRODUCT_ALREADY_PURCHASED',
            message: 'You have already purchased this product.',
            orderId: outcome.orderId,
          },
        });
        return;
      }

      res.status(200).json({
        data: {
          status: 'verified',
          orderId: outcome.orderId,
          orderNumber: outcome.orderNumber,
        },
      });

      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'payment.verify',
        entityType: 'payment',
        entityId: outcome.paymentId,
        oldValues: { status: 'pending' },
        newValues: { status: 'paid', amount: outcome.amountToman },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      console.error('[payment.verifyPayment]', error);
      res.status(500).json({ error: { code: 'VERIFICATION_ERROR', message: 'Failed to verify payment' } });
    }
  };

  getPaymentStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId } = req.params;
      const result = await query(
        'SELECT p.*, o.order_number FROM payments p JOIN orders o ON p.order_id = o.id WHERE o.id = $1 ORDER BY p.created_at DESC LIMIT 1',
        [orderId]
      );
      if (!result.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Payment not found' } });
        return;
      }
      const row = result.rows[0];
      res.status(200).json({
        data: {
          id: row.id,
          orderId: row.order_id,
          orderNumber: row.order_number,
          provider: row.provider,
          providerReference: row.provider_reference,
          amountToman: row.amount_toman,
          currency: row.currency,
          status: row.status,
          callbackVerified: row.callback_verified,
          verifiedAt: row.verified_at,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
      });
    } catch (error: any) {
      console.error('[payment.getPaymentStatus]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load payment status' } });
    }
  };

  uploadReceipt = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId } = req.params;
      const { fileName, filePath, mimeType, sizeBytes } = req.body ?? {};

      // Validate file type
      const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
      if (!allowedTypes.includes(mimeType)) {
        res
          .status(400)
          .json({ error: { code: 'INVALID_FILE_TYPE', message: 'Only PNG and JPEG images are allowed' } });
        return;
      }

      // Validate file size (5 MB max)
      const maxSize = 5 * 1024 * 1024;
      if (Number(sizeBytes) > maxSize) {
        res.status(400).json({ error: { code: 'FILE_TOO_LARGE', message: 'File exceeds 5 MB limit' } });
        return;
      }

      const receipt = await transaction(async (client) => {
        const orderResult = await client.query('SELECT id FROM orders WHERE id = $1', [orderId]);
        if (!orderResult.rows[0]) {
          return null;
        }
        const result = await client.query(
          `INSERT INTO payment_receipts (order_id, file_name, file_path, mime_type, size_bytes)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [orderId, fileName, filePath, mimeType, Number(sizeBytes) || 0]
        );
        await client.query(
          `UPDATE orders
           SET receipt_file_name = $2, receipt_file_path = $3, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1`,
          [orderId, fileName, filePath]
        );
        return result.rows[0];
      });

      if (!receipt) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      res.status(201).json({
        data: {
          id: receipt.id,
          orderId: receipt.order_id,
          fileName: receipt.file_name,
          filePath: receipt.file_path,
          mimeType: receipt.mime_type,
          sizeBytes: receipt.size_bytes,
          uploadedAt: receipt.uploaded_at,
        },
      });
    } catch (error: any) {
      console.error('[payment.uploadReceipt]', error);
      res.status(500).json({ error: { code: 'UPLOAD_ERROR', message: 'Failed to upload receipt' } });
    }
  };

  verifyReceipt = async (req: Request, res: Response): Promise<void> => {
    try {
      const { receiptId } = req.params;
      const verified = Boolean(req.body?.verified);
      const actorId = (req as any).user?.id ?? null;

      const receipt = await transaction(async (client) => {
        const receiptResult = await client.query(
          `SELECT pr.*, o.id as order_id, o.order_number
           FROM payment_receipts pr
           JOIN orders o ON pr.order_id = o.id
           WHERE pr.id = $1
           FOR UPDATE OF pr`,
          [receiptId]
        );
        if (!receiptResult.rows[0]) {
          return null;
        }
        const row = receiptResult.rows[0];

        await client.query(
          `UPDATE payment_receipts
           SET verified_by_admin_at = CURRENT_TIMESTAMP, verified_by_admin_id = $2
           WHERE id = $1`,
          [receiptId, actorId]
        );

        if (verified) {
          // Get order user_id and product IDs for purchase entitlement.
          const orderUserResult = await client.query(
            'SELECT user_id FROM orders WHERE id = $1',
            [row.order_id]
          );
          const orderUserId = orderUserResult.rows[0]?.user_id ?? null;

          const itemsResult = await client.query(
            'SELECT product_id FROM order_items WHERE order_id = $1',
            [row.order_id]
          );
          const productIds = itemsResult.rows.map((r) => r.product_id);

          // Purchase entitlement check: reject if user already owns this product.
          if (orderUserId && productIds.length > 0) {
            const existing = await client.query(
              `SELECT 1 FROM customer_purchases
               WHERE user_id = $1 AND product_id = ANY($2::uuid[])
               LIMIT 1`,
              [orderUserId, productIds]
            );
            if (existing.rows.length > 0) {
              // Roll back: do not mark this order as paid.
              throw Object.assign(
                new Error('PRODUCT_ALREADY_PURCHASED'),
                { statusCode: 409, code: 'PRODUCT_ALREADY_PURCHASED' }
              );
            }
          }

          await client.query(
            `UPDATE orders
             SET payment_status = 'paid', order_status = 'completed', shipping_status = 'delivered',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [row.order_id]
          );
          await client.query(
            `UPDATE payments
             SET status = 'paid', callback_verified = true, verified_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
             WHERE order_id = $1`,
            [row.order_id]
          );

          // Atomically record purchase entitlements for all items in this order.
          if (orderUserId) {
            for (const productId of productIds) {
              await client.query(
                `INSERT INTO customer_purchases (user_id, product_id, order_id)
                 VALUES ($1, $2, $3)`,
                [orderUserId, productId, row.order_id]
              );
            }
          }
        } else {
          await client.query(
            `UPDATE orders
             SET payment_status = 'pending', order_status = 'cancelled', shipping_status = 'not_sent',
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1`,
            [row.order_id]
          );
          await client.query(
            `UPDATE payments SET status = 'failed', updated_at = CURRENT_TIMESTAMP
             WHERE order_id = $1 AND status = 'pending'`,
            [row.order_id]
          );
        }

        return row;
      });

      if (!receipt) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Receipt not found' } });
        return;
      }

      res.status(200).json({
        data: { message: `Receipt ${verified ? 'approved' : 'rejected'}` },
      });

      await auditService.log({
        actorId,
        action: verified ? 'payment.receipt.approve' : 'payment.receipt.reject',
        entityType: 'payment_receipt',
        entityId: receiptId,
        oldValues: { status: 'pending' },
        newValues: { status: verified ? 'approved' : 'rejected' },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      if (error?.code === 'PRODUCT_ALREADY_PURCHASED') {
        res.status(409).json({
          error: {
            code: 'PRODUCT_ALREADY_PURCHASED',
            message: 'You have already purchased this product.',
          },
        });
        return;
      }
      console.error('[payment.verifyReceipt]', error);
      res.status(500).json({ error: { code: 'VERIFY_ERROR', message: 'Failed to verify receipt' } });
    }
  };
}

export const paymentController = new PaymentController();


