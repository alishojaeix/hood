import { Router } from 'express';
import { orderController } from '../controllers/orderController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public - create order
router.post('/', orderController.create);

// Public - get order by number (for customers)
router.get('/number/:orderNumber', orderController.getByOrderNumber);

// Admin routes
router.get('/', authenticate, authorize('super_admin'), orderController.getAll);
router.get('/:id', authenticate, authorize('super_admin'), orderController.getById);
router.patch('/:id/status', authenticate, authorize('super_admin'), orderController.updateStatus);

export default router;
