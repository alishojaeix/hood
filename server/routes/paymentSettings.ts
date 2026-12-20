import { Router } from 'express';
import { paymentSettingsController } from '../controllers/paymentSettingsController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Public route
router.get('/', paymentSettingsController.get);

// Admin route
router.put('/', authenticate, authorize('super_admin'), csrfProtection, paymentSettingsController.update);

export default router;
