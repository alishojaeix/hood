import { Router } from 'express';
import { discountController } from '../controllers/discountController';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// Public - get active discounts for checkout
router.get('/active', discountController.getAll);

// Admin routes
router.get('/', authenticate, authorize('super_admin', 'administrator', 'editor'), discountController.getAll);
router.get('/:id', authenticate, authorize('super_admin', 'administrator', 'editor'), discountController.getById);
router.post('/', authenticate, authorize('super_admin', 'administrator', 'editor'), discountController.create);
router.put('/:id', authenticate, authorize('super_admin', 'administrator', 'editor'), discountController.update);
router.delete('/:id', authenticate, authorize('super_admin', 'administrator'), discountController.delete);

export default router;
