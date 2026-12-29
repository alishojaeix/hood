import { Router } from 'express';
import { orderController } from '../controllers/orderController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Authenticated - create order (customer accounts only)
router.post('/', authenticate, authorize('customer'), orderController.create);

// Customer - own orders
router.get('/me', authenticate, authorize('customer'), orderController.getMine);

// Public - get order by number (for customers)
router.get('/number/:orderNumber', orderController.getByOrderNumber);

// Admin routes
router.get('/', authenticate, authorize('super_admin'), orderController.getAll);
router.get('/:id', authenticate, authorize('super_admin'), orderController.getById);
router.patch('/:id/status', authenticate, authorize('super_admin'), csrfProtection, orderController.updateStatus);

export default router;
