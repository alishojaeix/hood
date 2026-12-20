import { Router } from 'express';
import { inquiryController } from '../controllers/inquiryController.js';
import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();

// Public route
router.post('/', inquiryController.create);

// Admin routes
router.get('/', authenticate, authorize('super_admin'), inquiryController.getAll);

export default router;
