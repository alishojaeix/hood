import { Router } from 'express';
import { cmsController } from '../controllers/cmsController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public routes
router.get('/', cmsController.getAll);
router.get('/section/:section', cmsController.getBySection);

// Admin routes
router.put('/', authenticate, authorize('super_admin'), cmsController.update);
router.put('/bulk', authenticate, authorize('super_admin'), cmsController.bulkUpdate);

export default router;
