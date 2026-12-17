import { Router } from 'express';
import { inquiryController } from '../controllers/inquiryController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public route
router.post('/', inquiryController.create);

// Admin routes
router.get('/', authenticate, authorize('super_admin', 'administrator', 'editor', 'support'), inquiryController.getAll);

export default router;
