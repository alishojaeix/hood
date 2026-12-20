import { Router } from 'express';
import { paymentController } from '../controllers/paymentController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Public - create payment request (for checkout)
router.post('/create', paymentController.createPaymentRequest);

// Public - payment callback (webhook from provider)
router.post('/callback/:reference', paymentController.verifyPayment);

// Public - get payment status for an order
router.get('/status/:orderId', paymentController.getPaymentStatus);

// Admin - upload receipt
router.post('/receipts/:orderId', authenticate, authorize('super_admin'), csrfProtection, paymentController.uploadReceipt);

// Admin - verify/reject receipt
router.post('/receipts/:receiptId/verify', authenticate, authorize('super_admin'), csrfProtection, paymentController.verifyReceipt);

export default router;
