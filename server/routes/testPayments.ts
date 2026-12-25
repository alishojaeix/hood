import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';
import { config } from '../config/index.js';
import { testPaymentController } from '../controllers/testPaymentController.js';

const router = Router();

// TEST-ONLY route: only mounted when NOT in production.
// See server/index.ts for the mount guard.
router.post(
  '/test/confirm',
  authenticate,
  authorize('customer'),
  csrfProtection,
  testPaymentController.confirmTestPayment
);

export default router;
export const isTestRoute = true;
