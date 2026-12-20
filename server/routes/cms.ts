import { Router } from 'express';
import { cmsController } from '../controllers/cmsController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Public routes
router.get('/', cmsController.getAll);
router.get('/section/:section', cmsController.getBySection);

// Admin routes
router.put('/', authenticate, authorize('super_admin'), csrfProtection, cmsController.update);
router.put('/bulk', authenticate, authorize('super_admin'), csrfProtection, cmsController.bulkUpdate);

export default router;
