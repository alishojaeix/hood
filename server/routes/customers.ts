import { Router } from 'express';
import { customerController } from '../controllers/customerController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Customer routes
router.get('/me', authenticate, authorize('customer'), customerController.me);

// Admin routes
router.get('/', authenticate, authorize('super_admin'), customerController.getAll);
router.get('/:id', authenticate, authorize('super_admin'), customerController.getById);
router.patch('/:id', authenticate, authorize('super_admin'), csrfProtection, customerController.update);
router.patch('/:id/block', authenticate, authorize('super_admin'), csrfProtection, customerController.toggleBlock);

export default router;
