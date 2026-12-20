import { Router } from 'express';
import { storeSettingsController } from '../controllers/storeSettingsController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Public routes
router.get('/', storeSettingsController.getAll);

// Admin routes
router.put('/', authenticate, authorize('super_admin'), csrfProtection, storeSettingsController.update);
router.put('/bulk', authenticate, authorize('super_admin'), csrfProtection, storeSettingsController.bulkUpdate);

export default router;
