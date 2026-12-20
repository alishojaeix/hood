import { Router } from 'express';
import { discountController } from '../controllers/discountController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';

const router = Router();

// Public - get active discounts for checkout
router.get('/active', discountController.getAll);

// Admin routes
router.get('/', authenticate, authorize('super_admin'), discountController.getAll);
router.get('/:id', authenticate, authorize('super_admin'), discountController.getById);
router.post('/', authenticate, authorize('super_admin'), csrfProtection, discountController.create);
router.put('/:id', authenticate, authorize('super_admin'), csrfProtection, discountController.update);
router.delete('/:id', authenticate, authorize('super_admin'), csrfProtection, discountController.delete);

export default router;
