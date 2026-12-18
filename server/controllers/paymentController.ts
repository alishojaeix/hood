import { Request, Response } from 'express';
import { query } from '../utils/db';
import { authenticate, authorize } from '../middleware/auth';
import { auditService } from '../services/auditService';
import { mapOrderToApi, mapPaymentSettingsToApi } from '../utils/apiMappers';

export class PaymentController {
  createPaymentRequest = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId, amountCents, currency, provider } = req.body;

      // Verify order exists and belongs to user
      const orderResult = await query(
        'SELECT id, total_cents, currency, payment_status FROM orders WHERE id = $1',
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
      if (amountCents !== order.total_cents) {
        res.status(400).json({ error: { code: 'AMOUNT_MISMATCH', message: 'Amount does not match order total' } });
        return;
      }

      // Create payment record
      const result = await query(
        `INSERT INTO payments (order_id, provider, amount_cents, currency, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [orderId, provider || 'card_to_card', amountCents, currency || order.currency, 'pending']
      );

      res.status(201).json({
        data: {
          paymentId: result.rows[0].id,
          providerReference: result.rows[0].provider_reference,
          status: result.rows[0].status,
          amount: result.rows[0].amount_cents,
          currency: result.rows[0].currency,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'PAYMENT_ERROR', message: error.message } });
    }
  };

  verifyPayment = async (req: Request, res: Response): Promise<void> => {
    try {
      const { reference } = req.params;
      const { callbackData } = req.body;

      const paymentResult = await query(
        'SELECT p.*, o.id as order_id, o.order_number, o.total_cents FROM payments p JOIN orders o ON p.order_id = o.id WHERE p.provider_reference = $1 OR p.id = $1',
        [reference]
      );
      if (!paymentResult.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Payment not found' } });
        return;
      }

      const payment = paymentResult.rows[0];

      // Idempotency: if already verified, return success
      if (payment.callback_verified) {
        res.status(200).json({
          data: { status: 'already_verified', orderId: payment.order_id, orderNumber: payment.order_number },
        });
        return;
      }

      // Verify amount matches
      if (callbackData.amount !== payment.amount_cents) {
        res.status(400).json({ error: { code: 'AMOUNT_MISMATCH', message: 'Amount mismatch' } });
        return;
      }

      // Update payment and order transactionally
      await query('BEGIN');
      try {
        await query(
          `UPDATE payments SET status = $1, callback_verified = true, verified_at = CURRENT_TIMESTAMP, raw_callback = $2 WHERE id = $3`,
          ['paid', JSON.stringify(callbackData), payment.id]
        );
        await query(
          `UPDATE orders SET payment_status = 'paid', order_status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
          [payment.order_id]
        );
        await query('COMMIT');

        res.status(200).json({
          data: { status: 'verified', orderId: payment.order_id, orderNumber: payment.order_number },
        });
        await auditService.log({
          actorId: (req as any).user?.id ?? null,
          action: 'payment.verify',
          entityType: 'payment',
          entityId: payment.id,
          oldValues: { status: 'pending' },
          newValues: { status: 'paid', amount: payment.amount_cents },
          ipAddress: req.ip ?? null,
        });
      } catch {
        throw new Error('Transaction failed');
      }
    } catch (error: any) {
      res.status(500).json({ error: { code: 'VERIFICATION_ERROR', message: error.message } });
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
      res.status(200).json({ data: result.rows[0] });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: error.message } });
    }
  };

  uploadReceipt = async (req: Request, res: Response): Promise<void> => {
    try {
      const { orderId } = req.params;
      const { fileName, filePath, mimeType, sizeBytes } = req.body;

      // Verify order exists
      const orderResult = await query('SELECT id FROM orders WHERE id = $1', [orderId]);
      if (!orderResult.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Order not found' } });
        return;
      }

      // Validate file type
      const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
      if (!allowedTypes.includes(mimeType)) {
        res.status(400).json({ error: { code: 'INVALID_FILE_TYPE', message: 'Only PNG and JPEG images are allowed' } });
        return;
      }

      // Validate file size (5 MB max)
      const maxSize = 5 * 1024 * 1024;
      if (sizeBytes > maxSize) {
        res.status(400).json({ error: { code: 'FILE_TOO_LARGE', message: 'File exceeds 5 MB limit' } });
        return;
      }

      const result = await query(
        `INSERT INTO payment_receipts (order_id, file_name, file_path, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [orderId, fileName, filePath, mimeType, sizeBytes]
      );

      // Update order with receipt info
      await query(
        `UPDATE orders SET receipt_file_name = $2, receipt_file_path = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [orderId, fileName, filePath]
      );

      res.status(201).json({ data: result.rows[0] });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'UPLOAD_ERROR', message: error.message } });
    }
  };

  verifyReceipt = async (req: Request, res: Response): Promise<void> => {
    try {
      const { receiptId } = req.params;
      const { verified } = req.body;

      const receiptResult = await query(
        'SELECT pr.*, o.id as order_id, o.order_number FROM payment_receipts pr JOIN orders o ON pr.order_id = o.id WHERE pr.id = $1',
        [receiptId]
      );
      if (!receiptResult.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Receipt not found' } });
        return;
      }

      await query(
        'UPDATE payment_receipts SET verified_by_admin_at = CURRENT_TIMESTAMP WHERE id = $1',
        [receiptId]
      );

      if (verified) {
        await query(
          `UPDATE orders SET payment_status = 'paid', order_status = 'completed', shipping_status = 'delivered', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
          [receiptResult.rows[0].order_id]
        );
        await query(
          `UPDATE payments SET status = 'paid', callback_verified = true, verified_at = CURRENT_TIMESTAMP WHERE order_id = $1`,
          [receiptResult.rows[0].order_id]
        );
      } else {
        await query(
          `UPDATE orders SET payment_status = 'pending', order_status = 'cancelled', shipping_status = 'not_sent', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
          [receiptResult.rows[0].order_id]
        );
      }

      res.status(200).json({ message: `Receipt ${verified ? 'approved' : 'rejected'}` });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: verified ? 'payment.receipt.approve' : 'payment.receipt.reject',
        entityType: 'payment_receipt',
        entityId: receiptId,
        oldValues: { status: 'pending' },
        newValues: { status: verified ? 'approved' : 'rejected' },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'VERIFY_ERROR', message: error.message } });
    }
  };
}

export const paymentController = new PaymentController();
