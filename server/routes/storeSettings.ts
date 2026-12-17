import { Router } from 'express';
import { storeSettingsController } from '../controllers/storeSettingsController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public routes
router.get('/', storeSettingsController.getAll);

// Admin routes
router.put('/', authenticate, authorize('super_admin', 'administrator', 'editor'), storeSettingsController.update);
router.put('/bulk', authenticate, authorize('super_admin', 'administrator', 'editor'), storeSettingsController.bulkUpdate);

export default router;
