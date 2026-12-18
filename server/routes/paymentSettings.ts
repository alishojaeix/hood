import { Router } from 'express';
import { paymentSettingsController } from '../controllers/paymentSettingsController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public route
router.get('/', paymentSettingsController.get);

// Admin route
router.put('/', authenticate, authorize('super_admin', 'administrator', 'editor'), paymentSettingsController.update);

export default router;
